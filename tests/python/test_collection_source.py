import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from scripts import build_data, collection_source
from scripts.pipeline_models import SourceConfig


class CollectionTests(unittest.TestCase):
    def setUp(self):
        self.source = SourceConfig(
            slug="china",
            country="China",
            type="collection_url",
            url="https://example.org/collection",
            script_id="china-recs",
        )
        self.place = dict(
            id="tea",
            name_en="Tea House",
            name_zh="茶馆",
            categories=["cafe"],
            address_zh="上海",
            lat=31,
            lng=121,
            amap_url="https://ditu.amap.com/search?query=tea",
        )
        self.city = dict(id="city1", name="Shanghai", places=[self.place])
        self.data = {"cities": {"shanghai": self.city}}

    def guide(self):
        return collection_source.parse_collection(self.source, self.data)[
            "shanghai-china"
        ]

    def test_links_identity_and_categories(self):
        self.city["guide_url"] = self.source.url + "#city-shanghai"
        raw = self.guide()
        self.assertIsNone(raw.source_url)
        guide = build_data.normalize_guide("shanghai-china", raw, enrichment_cache={})
        place = guide.places[0]
        self.assertEqual(place.name, "Tea House 茶馆")
        self.assertEqual(place.maps_url, self.place["amap_url"])
        self.assertEqual(place.provenance.name.source, "collection")
        self.assertIn("cafe", place.tags)
        self.city["guide_url"] = "https://example.org/shanghai"
        self.place.update(name_en="New name", lat=None, lng=None)
        updated = self.guide()
        self.assertEqual(updated.source_url, self.city["guide_url"])
        self.assertEqual(build_data.stable_place_id(updated.places[0]), place.id)
        self.assertIsNone(updated.places[0].lat)

    def test_published_city_array_and_evidence(self):
        data = {
            "cities": [
                {
                    "id": "shanghai",
                    "name_en": "Shanghai",
                    "places": [
                        {
                            "id": "cn-shanghai-tea",
                            "name_en": "Tea House",
                            "address_en": "Bund",
                            "latitude": 31,
                            "longitude": 121,
                            "amap_url": self.place["amap_url"],
                            "evidence": [
                                {
                                    "source": "Guide",
                                    "year": 2026,
                                    "award": "★",
                                    "source_url": "https://example.org/award",
                                }
                            ],
                        }
                    ],
                }
            ]
        }
        guide = collection_source.parse_collection(self.source, data)["shanghai-china"]
        place = guide.places[0]
        self.assertEqual((place.address, place.lat, place.lng), ("Bund", 31, 121))
        self.assertEqual(place.collection_sources[0].detail, "★ · 2026")
        self.assertEqual(place.collection_id, "china:shanghai:cn-shanghai-tea")

    def test_takeout_rows(self):
        self.city["places"] = [
            dict(
                Title="Tea",
                Note="上海 | A quiet room | Amap: https://ditu.amap.com/search?query=tea",
                URL="https://www.google.com/maps/search/?query=tea",
                Latitude="31",
                Longitude="121",
            )
        ]
        place = self.guide().places[0]
        self.assertEqual(
            (place.note, place.address, place.lat, place.lng),
            ("A quiet room", "上海", 31, 121),
        )
        self.assertEqual(place.amap_url, self.place["amap_url"])

    def test_reject_invalid_data(self):
        for change in [
            dict(lat=100),
            dict(lng=None),
            dict(amap_url="javascript:alert(1)"),
            dict(amap_url="https://amap.com.example.org"),
            dict(id="../escape"),
        ]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.city["places"] = [self.place | change]
                self.guide()
        self.city["places"] = [self.place, self.place]
        with self.assertRaises(ValueError):
            self.guide()

    def test_refresh_overlay_and_failure_recovery(self):
        with (
            TemporaryDirectory() as tmp,
            patch.object(build_data, "RAW_DIR", Path(tmp)),
            patch.object(build_data, "LIST_OVERRIDES_DIR", Path(tmp) / "overrides"),
            patch.object(build_data, "load_sources", return_value=[self.source]),
            patch.object(
                collection_source, "fetch_collection", return_value=self.data
            ) as fetch,
        ):
            base = {
                "title": "Shanghai, China",
                "source_url": "https://maps.app.goo.gl/a",
                "places": [
                    dict(
                        name="Tea House 茶馆",
                        lat=31,
                        lng=121,
                        note="Saved",
                        maps_url="https://maps.app.goo.gl/b",
                    ),
                ],
            }
            path = Path(tmp) / "shanghai-china.json"
            path.write_text(json.dumps(base))
            self.city["places"].append(self.place | dict(id="other", lat=31.2))
            self.data["cities"]["suzhou"] = dict(
                id="city2", name="Suzhou", places=[self.place]
            )
            build_data.refresh_collection(self.source, selected=True)
            fetch.return_value = {"cities": {}}
            build_data.refresh_collection(self.source, selected=False)
            with self.assertRaises(ValueError):
                build_data.refresh_collection(self.source, selected=True)
            inputs = build_data.guide_inputs()
            self.assertEqual(set(inputs), {"shanghai-china", "suzhou-china"})
            guide = inputs["shanghai-china"]
            self.assertEqual(guide.source_url, base["source_url"])
            self.assertEqual(len(guide.places), 2)
            self.assertEqual(guide.places[0].note, "Saved")
            self.assertEqual(guide.places[0].amap_url, self.place["amap_url"])
            self.assertEqual(json.loads(path.read_text()), base)
