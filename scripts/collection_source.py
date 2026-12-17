"""Read a published collection once during refresh, then build city guides offline."""

from __future__ import annotations

from collections import Counter
import hashlib
import json
import re
from time import monotonic
from urllib.parse import urlencode, urlsplit

if __package__:
    from .pipeline_models import (
        CollectionDetails,
        CollectionFact,
        EditorialSource,
        RawPlace,
        RawSavedList,
        SourceConfig,
    )
else:
    from pipeline_models import (
        CollectionDetails,
        CollectionFact,
        EditorialSource,
        RawPlace,
        RawSavedList,
        SourceConfig,
    )


def fetch_collection(source: SourceConfig) -> dict:
    from cloakbrowser import launch
    from playwright.sync_api import Error

    browser = launch(headless=True)
    try:
        page = browser.new_page()
        page.goto(source.url, wait_until="domcontentloaded", timeout=30000)
        deadline = monotonic() + 20
        while monotonic() < deadline:
            for frame in page.frames:
                try:
                    text = frame.evaluate(
                        """id => document.getElementById(id)?.textContent""",
                        source.script_id,
                    )
                except Error:  # Frames can be replaced while the share page loads.
                    continue
                if text:
                    return json.loads(text)
            page.wait_for_timeout(250)
        raise ValueError(f"Missing collection JSON #{source.script_id}")
    finally:
        browser.close()


def checked_url(value: str, domains: tuple[str, ...] = ()) -> str:
    parsed = urlsplit(value)
    host = parsed.hostname
    if (
        parsed.scheme != "https"
        or not host
        or parsed.username is not None
        or "\\" in value
        or any(c.isspace() for c in value)
        or (domains and not any(host == d or host.endswith("." + d) for d in domains))
    ):
        raise ValueError("Invalid collection link")
    return value


def rows(data):
    if isinstance(data, dict):
        return data.items()
    if isinstance(data, list):
        return ((None, item) for item in data)
    raise ValueError("Expected a collection object or list")


def identifier(value) -> str:
    if not isinstance(value, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", value):
        raise ValueError("Invalid collection identifier")
    return value


def optional_url(value: object) -> str | None:
    if isinstance(value, str):
        try:
            return checked_url(value)
        except ValueError:
            pass
    return None


def collection_details(row: dict) -> CollectionDetails | None:
    info = row.get("enrichment")
    if not isinstance(info, dict):
        return None
    result = CollectionDetails()
    for key in ("opening_hours", "reservations", "rating", "review_insights"):
        item = info.get(key)
        if not isinstance(item, dict):
            continue
        text = ""
        links = [item.get("source_url")]
        if key == "opening_hours":
            text = joined(item, "text")
            closing = joined(item, "closing_days")
            if closing and not closing.startswith(("None ", "No regular ", "Not stated", "Not verified")):
                text = f"{text} · Closing days: {closing}" if text else f"Closing days: {closing}"
        elif key == "reservations":
            text = joined(item, "instructions", "wechat")
            result.booking_url = optional_url(item.get("booking_url"))
            phone = item.get("phone")
            if isinstance(phone, str) and re.fullmatch(r"\+[0-9 ()-]{7,25}", phone):
                result.phone = phone
            elif isinstance(phone, str):
                text = " · ".join(filter(None, [phone, text]))
        elif key == "rating":
            value, scale = item.get("value"), item.get("scale")
            if not (
                type(value) in (float, int)
                and type(scale) in (float, int)
                and 0 <= value <= scale
                and scale > 0
                and isinstance(item.get("source"), str)
                and item["source"].strip()
            ):
                continue
            count = item.get("review_count")
            text = f"{value:g}/{scale:g} · {item['source']}"
            result.rating_label = text
            if type(count) is int and count > 0:
                text += f" · {count:,} reviews"
        else:
            summary = item.get("summary")
            if not isinstance(summary, str):
                continue
            text = summary.removeprefix("Own synthesis:").strip()
            text = text[:1].upper() + text[1:]
            links = item.get("source_urls") or []
            if not isinstance(links, list):
                links = []
            if item.get("evidence_quality") in ("sparse", "stale"):
                text = (
                    "Limited reviews. "
                    if item["evidence_quality"] == "sparse"
                    else "Older reviews. "
                ) + text
        if text:
            result.facts[key] = fact(item, text, links)

    prices = info.get("pricing") or {}
    for key in ("average_spend", "tasting_menu"):
        item = prices.get(key) if isinstance(prices, dict) else None
        if not isinstance(item, dict):
            continue
        note = joined(item, "note")
        amount, currency = item.get("amount"), item.get("currency")
        # Menu notes often identify historical prices or a different currency/branch.
        if (
            type(amount) in (float, int)
            and amount > 0
            and re.fullmatch(r"[A-Z]{3}", str(currency))
        ):
            if key == "average_spend" or not note:
                note = " · ".join(filter(None, [f"{currency} {amount:,g}", note]))
        if note:
            result.facts[key] = fact(item, note, [item.get("source_url")])

    seen = {e.get("source_url") for e in row.get("evidence", [])}
    for entry in info.get("editorial") or []:
        if not isinstance(entry, dict):
            continue
        url = optional_url(entry.get("url"))
        if url and url not in seen:
            seen.add(url)
            result.reading.append(
                EditorialSource(
                    publisher=joined(entry, "publication") or urlsplit(url).hostname,
                    detail=joined(entry, "title", "date"),
                    url=url,
                )
            )
    # Only link out to the publisher page. A photo URL never grants reuse rights.
    for photo in info.get("photos") or []:
        if (
            isinstance(photo, dict)
            and (url := optional_url(photo.get("source")))
            and url not in seen
        ):
            result.reading.append(
                EditorialSource(
                    publisher="Photo source",
                    detail=joined(photo, "attribution"),
                    url=url,
                )
            )
            seen.add(url)
    return (
        result
        if result.facts or result.reading or result.phone or result.booking_url
        else None
    )


def joined(item: dict, *keys: str) -> str:
    return " · ".join(
        item[k].strip()
        for k in keys
        if isinstance(item.get(k), str) and item[k].strip()
    )


def fact(item: dict, text: str, links: list) -> CollectionFact:
    return CollectionFact(
        text=text,
        verified_at=joined(item, "verified_at") or None,
        urls=list(dict.fromkeys(url for link in links if (url := optional_url(link)))),
    )


def parse_place(row: dict, namespace: str, key: str | None) -> RawPlace:
    name = row.get("name_en") or row.get("name") or row.get("Title") or ""
    local = row.get("name_zh")
    if local and local not in name:
        name = f"{name} {local}"
    if not name.strip():
        raise ValueError("Missing place name")
    address = row.get("address_zh") or row.get("address_en") or row.get("address")
    note = row.get("description") or row.get("note")
    amap = row.get("amap_url")
    if row.get("Note"):
        # The original Google Takeout export packed these three fields into Note.
        body, _, link = row["Note"].partition(" | Amap: ")
        amap = amap or link
        prefix, sep, copy = body.partition(" | ")
        if sep:
            address = address or prefix
        note = note or (copy if sep else body)
    google = row.get("google_maps_url") or row.get("URL")
    if google:
        checked_url(google, ("google.com", "maps.app.goo.gl"))
    if amap:
        checked_url(amap, ("amap.com",))
    if not google and not amap:
        google = "https://www.google.com/maps/search/?" + urlencode(
            {"api": 1, "query": f"{name} {address or ''}".strip()}
        )

    lat = row.get("lat", row.get("latitude", row.get("Latitude")))
    lng = row.get("lng", row.get("longitude", row.get("Longitude")))
    if lat in ("", None) and lng in ("", None):
        lat = lng = None
    elif (
        lat in ("", None)
        or lng in ("", None)
        or not -90 <= float(lat) <= 90
        or not -180 <= float(lng) <= 180
    ):
        raise ValueError("Invalid WGS84 coordinate pair")

    place_id = row.get("place_id") or row.get("id") or key
    if not place_id and row.get("Title"):
        place_id = hashlib.sha256(name.encode()).hexdigest()[:16]
    return RawPlace(
        collection_id=f"{namespace}:{identifier(place_id)}",
        collection_details=collection_details(row),
        collection_sources=[
            EditorialSource(
                publisher=evidence["source"],
                url=checked_url(evidence["source_url"]),
                detail=" · ".join(
                    str(evidence[k])
                    for k in ("award", "year", "detail")
                    if evidence.get(k)
                ),
            )
            for evidence in row.get("evidence", [])
            if evidence.get("source_url") and evidence.get("source")
        ],
        business_status=row.get("business_status"),
        name=name.strip(),
        address=address,
        note=note,
        lat=lat,
        lng=lng,
        maps_url=google or amap,
        amap_url=amap or None,
        types=row.get("categories") or [],
    )


def parse_collection(source: SourceConfig, data: dict) -> dict[str, RawSavedList]:
    guides = {}
    # Shared IDs may refer to a building or two different branches. Keep search in those cases.
    poi_counts = Counter(
        row.get("amap_poi_id")
        for _, city in rows(data["cities"])
        for _, row in rows(city["places"])
        if isinstance(row.get("amap_poi_id"), str)
    )
    for key, city in rows(data["cities"]):
        city_id = identifier(
            city.get("city_id") or city.get("id") or key or city.get("slug")
        )
        slug = identifier(city.get("slug") or key or city_id).lower().replace("_", "-")
        guide_slug = f"{slug}-{source.slug}"
        name = city.get("name_en") or city.get("name")
        places = []
        for place_key, row in rows(city["places"]):
            place = parse_place(row, f"{source.slug}:{city_id}", place_key)
            poi = row.get("amap_poi_id")
            if (
                isinstance(poi, str)
                and re.fullmatch(r"B[A-Z0-9]{9}", poi)
                and poi_counts[poi] == 1
            ):
                place.amap_url = f"https://uri.amap.com/poidetail?poiid={poi}"
            places.append(place)
        if (
            not places
            or not name
            or guide_slug in guides
            or len({p.collection_id for p in places}) != len(places)
        ):
            raise ValueError(f"Empty or duplicate collection data for {guide_slug}")
        url = city.get("guide_url")
        # Fragment links on embedded shares open the master page at the top.
        if url and (
            url.startswith("#")
            or url.split("#")[0].rstrip("/") == source.url.split("#")[0].rstrip("/")
        ):
            url = None
        guides[guide_slug] = RawSavedList(
            list_id=city_id,
            title=f"{name}, {source.country}",
            configured_source_type=source.type,
            source_url=checked_url(url) if url else None,
            places=places,
        )
    if not guides:
        raise ValueError("Empty collection")
    return guides
