"""Medical data extraction module for HealthDecode (Member 4).

Parses raw report text into structured laboratory test records containing:
test_name, raw_value, unit, reference_range, report_flag, and raw_line.
"""

import re
from typing import Dict, List, Optional


# Lines matching these patterns are report headers/metadata, not lab test rows.
SKIP_LINE_PATTERNS = [
    r"^\s*[-=_*]{3,}\s*$",
    r"\bpatient\s*name\b",
    r"\bpatient\s*id\b",
    r"\bage\s*/\s*gender\b",
    r"\breport\s*date\b",
    r"\breferred\s*by\b",
    r"\btest\s*name\b.*\bresult\b",
    r"\bdiagnostic\s+laboratory\b",
    r"\bphone\s*:",
    r"^\s*note\s*:",
    r"^\s*page\s+\d+",
    r"\bfictional\s+sample\b",
]

# Common laboratory units to help separate values, units, and reference ranges.
UNIT_PATTERN = (
    r"(?:g/dL|mg/dL|ug/dL|ng/mL|pg/mL|mIU/L|uIU/mL|IU/L|U/L|"
    r"cells/uL|cells/mm3|x10\^3/uL|x10\^6/uL|10\^3/uL|10\^6/uL|"
    r"mmol/L|mEq/L|umol/L|fL|pg|%|mm/hr|sec|s)"
)

RANGE_PATTERN = (
    r"(?:"
    r"\d+(?:\.\d+)?\s*(?:-|to|–|—)\s*\d+(?:\.\d+)?"
    r"|(?:<=|>=|<|>)\s*\d+(?:\.\d+)?"
    r")"
)

FLAG_PATTERN = r"(?:\b(?:HIGH|LOW|NORMAL|ABNORMAL|BORDERLINE|H|L)\b|\*)"


def _should_skip_line(line: str) -> bool:
    """Return True if a line looks like a header, divider, or metadata line."""
    stripped = line.strip()
    if len(stripped) < 3:
        return True
    lowered = stripped.lower()
    for pattern in SKIP_LINE_PATTERNS:
        if re.search(pattern, lowered):
            return True
    return False


def _extract_flag(text: str) -> tuple[Optional[str], str]:
    """Extract a report-provided flag (e.g., H, L, HIGH, LOW) and return (flag, remaining_text)."""
    match = re.search(rf"(?:^|\s)[\[\(]?({FLAG_PATTERN})[\]\)]?(?:\s|$)", text, re.IGNORECASE)
    if not match:
        return None, text
    flag = match.group(1).upper()
    cleaned = (text[: match.start()] + " " + text[match.end() :]).strip()
    return flag, cleaned


def _parse_pipe_or_colon_line(line: str) -> Optional[Dict[str, Optional[str]]]:
    """Parse delimited lines such as 'TSH | 5.6 | mIU/L | 0.4 - 4.0 | HIGH' or 'Hemoglobin: 11.8 g/dL (13.0 - 17.0)'."""
    if "|" in line:
        parts = [p.strip() for p in line.split("|") if p.strip()]
        if len(parts) >= 2:
            test_name = parts[0]
            raw_value = parts[1]
            unit = parts[2] if len(parts) >= 3 else None
            ref_range = parts[3] if len(parts) >= 4 else None
            flag = parts[4].upper() if len(parts) >= 5 else None
            return {
                "test_name": test_name,
                "raw_value": raw_value,
                "unit": unit,
                "reference_range": ref_range,
                "report_flag": flag,
                "raw_line": line.strip(),
            }

    colon_match = re.match(r"^([A-Za-z][A-Za-z0-9\s\-\(\)/]+?)\s*:\s*(.+)$", line.strip())
    if colon_match:
        test_name = colon_match.group(1).strip()
        rest = colon_match.group(2).strip()
        # Avoid treating metadata like "Phone: 123" as a lab test unless rest looks like a lab result.
        if not re.search(r"\d|N/A|NA|missing|pending|\?", rest, re.IGNORECASE):
            return None
        return _parse_test_body(test_name, rest, line.strip())

    return None


def _parse_test_body(
    test_name: str, body: str, raw_line: str
) -> Optional[Dict[str, Optional[str]]]:
    """Parse the value, unit, reference range, and flag from the remainder of a test line."""
    working = body.strip()

    # Extract reference range if present (with optional Ref:/Range: prefix or parentheses).
    ref_range: Optional[str] = None
    ref_match = re.search(
        rf"(?:\(?\s*(?:ref(?:erence)?(?:\s*range)?\s*[:=]?\s*)?({RANGE_PATTERN})\s*\)?)",
        working,
        re.IGNORECASE,
    )
    if ref_match:
        ref_range = re.sub(r"\s+", " ", ref_match.group(1)).strip()
        working = (working[: ref_match.start()] + " " + working[ref_match.end() :]).strip()

    # Extract report-provided flag if present.
    flag, working = _extract_flag(working)

    # Extract unit if present.
    unit: Optional[str] = None
    unit_match = re.search(rf"({UNIT_PATTERN})", working, re.IGNORECASE)
    if unit_match:
        unit = unit_match.group(1).strip()
        working = (working[: unit_match.start()] + " " + working[unit_match.end() :]).strip()

    # What remains should be the raw value (number, uncertain OCR token, or missing marker).
    raw_value: Optional[str] = working.strip(" ,;()[]") or None

    if not test_name or (raw_value is None and ref_range is None and unit is None):
        return None

    return {
        "test_name": test_name.strip(),
        "raw_value": raw_value,
        "unit": unit,
        "reference_range": ref_range,
        "report_flag": flag,
        "raw_line": raw_line,
    }


def _parse_columnar_line(line: str) -> Optional[Dict[str, Optional[str]]]:
    """Parse space-aligned or tab-aligned lab report rows."""
    stripped = line.strip()

    # Strategy 1: Split on 2+ spaces or tabs (common in printed lab tables).
    columns = [col.strip() for col in re.split(r"\t+|\s{2,}", stripped) if col.strip()]
    if len(columns) >= 2:
        test_name = columns[0]
        # Ensure test_name starts with letters and isn't purely numeric.
        if re.match(r"^[A-Za-z]", test_name):
            body = "  ".join(columns[1:])
            parsed = _parse_test_body(test_name, body, stripped)
            if parsed:
                return parsed

    # Strategy 2: Single-spaced lines like "Platelet Count 250000 cells/uL 150000 - 450000".
    single_match = re.match(
        r"^([A-Za-z][A-Za-z0-9\s\-\(\)/]*?)\s+"
        r"([~?\-\+]?\d[^\s]*|N/A|NA|null|none|missing|pending)"
        r"(?:\s+(.*))?$",
        stripped,
        re.IGNORECASE,
    )
    if single_match:
        test_name = single_match.group(1).strip()
        val_token = single_match.group(2).strip()
        rest = (single_match.group(3) or "").strip()
        return _parse_test_body(test_name, f"{val_token} {rest}".strip(), stripped)

    return None


def extract_medical_data(raw_text: str) -> List[Dict[str, Optional[str]]]:
    """Extract structured laboratory test records from raw report text.

    Args:
        raw_text: Raw text obtained from PyMuPDF or Tesseract OCR.

    Returns:
        List of dictionaries with test_name, raw_value, unit, reference_range,
        report_flag, and raw_line.
    """
    if not raw_text or not raw_text.strip():
        return []

    records: List[Dict[str, Optional[str]]] = []

    for line in raw_text.splitlines():
        if _should_skip_line(line):
            continue

        parsed = _parse_pipe_or_colon_line(line)
        if not parsed:
            parsed = _parse_columnar_line(line)

        if parsed:
            records.append(parsed)

    return records
