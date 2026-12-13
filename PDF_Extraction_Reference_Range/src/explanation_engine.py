"""Medical explanation engine for HealthDecode (Member 4).

Uses data/medical_glossary.json to provide simple, educational explanations
for laboratory tests without diagnosing conditions or recommending medication.
"""

import json
import re
from pathlib import Path
from typing import Any, Dict, Optional


DEFAULT_GLOSSARY_PATH = Path(__file__).resolve().parent.parent / "data" / "medical_glossary.json"


def _normalize_name(name: str) -> str:
    """Normalize a test name for matching against glossary keys and aliases."""
    cleaned = re.sub(r"[^a-z0-9\s\+\-]", " ", name.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


class ExplanationEngine:
    """Loads the medical glossary and generates simple educational explanations."""

    def __init__(self, glossary_path: Optional[str] = None) -> None:
        path = Path(glossary_path) if glossary_path else DEFAULT_GLOSSARY_PATH
        if not path.exists():
            raise FileNotFoundError(f"Medical glossary file not found: {path}")

        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)

        self.disclaimer: str = data.get(
            "_disclaimer",
            "Educational information only. Consult a healthcare professional for medical advice.",
        )
        self.tests: Dict[str, Dict[str, Any]] = data.get("tests", {})
        self._alias_map: Dict[str, str] = {}

        for key, entry in self.tests.items():
            self._alias_map[_normalize_name(key)] = key
            for alias in entry.get("aliases", []):
                self._alias_map[_normalize_name(alias)] = key

    def explain_test(self, test_name: str, status: str = "UNKNOWN") -> str:
        """Return a simple educational explanation for a laboratory test and its status."""
        normalized = _normalize_name(test_name)
        glossary_key = self._alias_map.get(normalized)

        if not glossary_key:
            return (
                f"{test_name} is a laboratory measurement included on your report. "
                "A detailed plain-language entry for this test is not yet in the local glossary. "
                "Please ask a qualified healthcare professional to explain what this result means for you."
            )

        entry = self.tests[glossary_key]
        parts = [entry["simple_explanation"]]

        if status == "BELOW RANGE" and entry.get("low_note"):
            parts.append(entry["low_note"])
        elif status == "ABOVE RANGE" and entry.get("high_note"):
            parts.append(entry["high_note"])
        elif status == "WITHIN RANGE":
            parts.append("Your result falls within the reference range printed on this report.")
        else:
            parts.append(
                "Because the value or reference range could not be verified automatically, "
                "please review this item directly on the original report with a doctor."
            )

        return " ".join(parts)
