import json
import sys
import unittest
from contextlib import contextmanager
from email.message import Message
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from scripts import editorial_sources as editorial
from scripts.pipeline_models import EditorialSource


class EditorialTests(unittest.TestCase):
    def test_rejects_impersonators_and_unverified_claims(self):
        article = "The quiet counter serves a fragrant broth simmered all morning."
        url = "https://www.timeout.com/tokyo/restaurants/example"
        candidate = {
            "url": url,
            "detail": "The review highlights the long-simmered broth.",
            "evidence": article,
        }
        headers = Message()
        headers["Content-Type"] = "text/html"

        @contextmanager
        def respond(*args, **kwargs):
            yield SimpleNamespace(
                headers=headers,
                geturl=lambda: url,
                read=lambda limit: f"<h1>Tokyo</h1><p>Noodle House. {article}</p>".encode(),
            )

        with patch.object(
            editorial, "build_opener", return_value=SimpleNamespace(open=respond)
        ):
            self.assertEqual(
                editorial.verified_source(candidate, "Noodle House", "Tokyo").publisher,
                "Time Out",
            )
            self.assertIsNone(
                editorial.verified_source(candidate, "Different Branch", "Tokyo")
            )
            self.assertIsNone(
                editorial.verified_source(candidate, "Noodle House", "Osaka")
            )
            self.assertIsNone(
                editorial.verified_source(
                    {**candidate, "evidence": "A different review that is missing."},
                    "Noodle House",
                    "Tokyo",
                )
            )
        for url in (
            "https://eater.com.evil.test/place",
            "https://timeout.com@localhost/place",
            "http://eater.com/review",
        ):
            self.assertIsNone(editorial.publisher(url))

    def test_rebuild_is_offline_and_reuses_only_matching_identity(self):
        place = SimpleNamespace(
            id="123",
            name="Noodle House",
            address="1 Main",
            top_pick=True,
            hidden=False,
            status="active",
            editorial_sources=[],
        )
        guide = SimpleNamespace(
            slug="tokyo", city_name="Tokyo", country_name="Japan", places=[place]
        )
        source = EditorialSource(
            publisher="Time Out",
            url="https://timeout.com/tokyo/article",
            detail="A long-simmered broth.",
        )
        with (
            TemporaryDirectory() as tmp,
            patch.object(editorial.shutil, "which", return_value="/codex"),
            patch.object(editorial, "research", return_value=[source]) as research,
        ):
            path = Path(tmp)
            editorial.apply_editorial_sources([guide], path, 1, {"osaka"}, kind="codex")
            editorial.apply_editorial_sources([guide], path, 1, {"tokyo"})
            research.assert_not_called()
            editorial.apply_editorial_sources([guide], path, 1, {"tokyo"}, kind="codex")
            place.editorial_sources = []
            editorial.apply_editorial_sources([guide], path, 0, set())
            self.assertEqual(place.editorial_sources, [source])
            editorial.apply_editorial_sources([guide], path, 1, set(), kind="codex")
            research.assert_called_once()
            place.address = "Different address"
            editorial.apply_editorial_sources([guide], path, 0, set())
            self.assertEqual(place.editorial_sources, [])
            research.return_value = []
            editorial.apply_editorial_sources([guide], path, 1, set(), kind="codex")
            editorial.apply_editorial_sources([guide], path, 1, set(), kind="codex")
            self.assertEqual(research.call_count, 2)
            self.assertEqual(place.editorial_sources, [])

    def test_custom_harness_receives_typed_request_and_returns_candidates(self):
        with TemporaryDirectory() as tmp:
            script = Path(tmp) / "wrapper with spaces.py"
            script.write_text(
                "import json, os, sys\n"
                "request = json.load(sys.stdin)\n"
                "assert sys.argv[1:] == ['travel profile']\n"
                "assert request['version'] == 1 and request['target']['city'] == 'Tokyo'\n"
                "assert 'eater.com' in request['publishers'] and request['response_schema']\n"
                "assert 'GITHUB_TOKEN' not in os.environ\n"
                "print(json.dumps({'sources': [{'url': 'candidate'}]}))\n"
            )
            command = json.dumps([sys.executable, str(script), "travel profile"])
            harness = editorial.resolve_harness("custom", command)
            guide = SimpleNamespace(city_name="Tokyo", country_name="Japan")
            place = SimpleNamespace(
                name="Example", address="Main", primary_category="Cafe"
            )
            with patch.object(
                editorial, "verified_source", return_value=None
            ) as verify:
                self.assertEqual(editorial.research(harness, place, guide), [])
                verify.assert_called_once_with({"url": "candidate"}, "Example", "Tokyo")
            self.assertIsNone(editorial.resolve_harness("off", command))
            for malformed in ("", '"shell string"', "[]", "[null]"):
                with self.assertRaises(ValueError):
                    editorial.resolve_harness("custom", malformed)
