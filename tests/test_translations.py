"""Every glossary test must have complete Kannada and Hindi text."""
from services.reference_data import TESTS
from services.translations import CATEGORIES, LANGUAGES, TEST_TEXT


def test_every_test_is_translated():
    assert set(TEST_TEXT) == set(TESTS)
    for key, t in TESTS.items():
        for lang in LANGUAGES:
            text = TEST_TEXT[key][lang]
            for field in ("name", "what", "low", "high"):
                assert text.get(field, "").strip(), f"{key}.{lang}.{field} missing"
            assert bool(text.get("note")) == bool(t["note"]), f"{key}.{lang}.note mismatch"
        assert t["category"] in CATEGORIES


def test_glossary_endpoint_returns_translations(client):
    tests = client.get("/api/glossary").get_json()["tests"]
    hb = next(t for t in tests if t["test_key"] == "hemoglobin")
    assert hb["translations"]["kn"]["name"] == "ಹಿಮೋಗ್ಲೋಬಿನ್"
    assert hb["translations"]["hi"]["category"] == "रक्त कोशिका गणना"
