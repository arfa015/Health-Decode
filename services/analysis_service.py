"""Turns raw report text (or typed values) into structured, explained results.

Two entry points:
  parse_text(text)        -> list of rows found in text: name, value, unit, ref_low, ref_high
  analyze_items(items, sex) -> list of results with status low/normal/high/unknown + explanation
"""
import re

from services.reference_data import DISCLAIMER, IGNORED_WORDS, TESTS
from services.translations import translations_for

# ---------------------------------------------------------------- units
_UNIT_SYNONYMS = {
    "/ul": "/ul", "cells/ul": "/ul", "/mm3": "/cumm", "/cumm": "/cumm", "cells/cumm": "/cumm",
    "cumm": "/cumm", "cells/mm3": "/cumm", "/cmm": "/cumm",
    "10^3/ul": "10^3/ul", "10^3/l": "10^3/ul", "thou/ul": "10^3/ul", "k/ul": "10^3/ul",
    "10^9/l": "10^9/l", "10^6/ul": "10^6/ul", "10^12/l": "10^12/l",
    "million/cumm": "million/cumm", "mill/cumm": "million/cumm", "million/ul": "million/ul",
    "mil/cumm": "million/cumm", "m/ul": "million/ul",
    "lakhs/cumm": "lakhs/cumm", "lakh/cumm": "lakhs/cumm", "lac/cumm": "lakhs/cumm",
    "mm/hr": "mm/hr", "mm/h": "mm/hr", "mm/1sthr": "mm/hr", "mm/hour": "mm/hr",
    "iu/l": "iu/l", "u/l": "u/l", "miu/l": "miu/l", "uiu/ml": "uiu/ml", "miu/ml": "miu/ml",
    "g/dl": "g/dl", "g/l": "g/l", "mg/dl": "mg/dl", "mg/l": "mg/l", "mmol/l": "mmol/l",
    "meq/l": "meq/l", "umol/l": "umol/l", "nmol/l": "nmol/l", "pmol/l": "pmol/l",
    "ng/ml": "ng/ml", "pg/ml": "pg/ml", "ng/dl": "ng/dl", "ug/dl": "ug/dl", "mcg/dl": "mcg/dl",
    "ug/l": "ug/l", "fl": "fl", "pg": "pg", "%": "%",
}
# "10^3/ul" (thousand per microlitre) is written as 10^3/ul in reference data
_UNIT_SYNONYMS["10^3/ul"] = "10^3/ul"


def normalize_unit(raw):
    """'×10³/µL' -> '10^3/ul'.  Returns None when the text is not a known unit."""
    if not raw:
        return None
    s = raw.strip().lower()
    for a, b in (("µ", "u"), ("μ", "u"), ("³", "3"), ("⁶", "6"), ("⁹", "9"), ("¹²", "12"),
                 ("×", "x"), ("*", "^"), (" ", ""), ("per", "/")):
        s = s.replace(a, b)
    s = re.sub(r"^x?10\^?(\d+)", r"10^\1", s)
    s = s.rstrip(".,;")
    return _UNIT_SYNONYMS.get(s)


# ---------------------------------------------------------------- finding tests
def _alias_regex():
    pairs = []
    for key, t in TESTS.items():
        for alias in t["aliases"]:
            pairs.append((alias, key))
    pairs.sort(key=lambda p: -len(p[0]))  # longest alias first, so "ldl cholesterol" beats "cholesterol"
    lookup = {}
    parts = []
    for alias, key in pairs:
        flexible = r"[\s\-_:/]*".join(re.escape(w) for w in re.split(r"[\s\-_]+", alias) if w)
        parts.append(flexible)
        lookup.setdefault(re.sub(r"[\s\-_:/]+", "", alias.lower()), key)
    rx = re.compile(r"(?<![A-Za-z0-9])(" + "|".join(parts) + r")(?![A-Za-z0-9])", re.IGNORECASE)
    return rx, lookup


_ALIAS_RX, _ALIAS_LOOKUP = _alias_regex()


def find_test(text):
    """Return (test_key, match) for the first/longest known test name inside text."""
    m = _ALIAS_RX.search(text)
    if not m:
        return None, None
    squashed = re.sub(r"[\s\-_:/]+", "", m.group(1).lower())
    return _ALIAS_LOOKUP.get(squashed), m


# ---------------------------------------------------------------- parsing report text
_NUM = r"(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)"
_FILLER = r"(?:\s|[:.\-–|*])*"
_VALUE_RX = re.compile(r"^" + _FILLER + r"(?:\([^)]{0,30}\)" + _FILLER + r")*(" + _NUM + r")")
_RANGE_RX = re.compile(r"(" + _NUM + r")\s*(?:-|–|—|to)\s*(" + _NUM + r")")
_LESS_RX = re.compile(r"(?:<=?|≤|less than|upto|up to|below)\s*(" + _NUM + r")", re.IGNORECASE)
_MORE_RX = re.compile(r"(?:>=?|≥|greater than|above|more than)\s*(" + _NUM + r")", re.IGNORECASE)
_FLAG_TOKENS = {"h", "l", "high", "low", "(h)", "(l)", "h*", "l*", "*", "|", "h/l"}


def _to_float(s):
    return float(s.replace(",", ""))


def parse_line(line):
    """Try to read one report line like 'Haemoglobin 10.5 g/dL 12.0 - 15.5'. Returns dict or None."""
    low = line.lower()
    if any(w in low for w in IGNORED_WORDS) or len(line) > 300:
        return None
    key, m = find_test(line)
    if not key:
        return None
    rest = line[m.end():]
    vm = _VALUE_RX.match(rest)
    if not vm:
        return None
    value = _to_float(vm.group(1))
    after = rest[vm.end():]

    unit = None
    tokens = after.split()
    consumed = 0
    for i, tok in enumerate(tokens[:4]):
        if tok.lower() in _FLAG_TOKENS:
            consumed = i + 1
            continue
        cand = normalize_unit(tok)
        if cand is None and i + 1 < len(tokens):  # units split by spaces, e.g. "million / cumm"
            cand = normalize_unit(tok + tokens[i + 1])
            if cand:
                consumed = i + 2
                unit = cand
                break
        if cand:
            unit = cand
            consumed = i + 1
            break
        break
    raw_unit = None
    if unit:
        # keep the unit exactly as written in the report (e.g. "g/dL", "/µL")
        raw_unit = next((t for t in tokens[:consumed] if normalize_unit(t) == unit), unit)
    tail = " ".join(tokens[consumed:]) if unit else after

    ref_low = ref_high = None
    rm = _RANGE_RX.search(tail)
    if rm:
        a, b = _to_float(rm.group(1)), _to_float(rm.group(2))
        if a <= b:
            ref_low, ref_high = a, b
    else:
        lm, mm = _LESS_RX.search(tail), _MORE_RX.search(tail)
        if lm:
            ref_high = _to_float(lm.group(1))
        elif mm:
            ref_low = _to_float(mm.group(1))

    return {
        "name": TESTS[key]["name"], "test_key": key, "value": value,
        "unit": raw_unit, "ref_low": ref_low, "ref_high": ref_high,
    }


def parse_text(text):
    """Scan all lines of a report and return the rows that look like test results."""
    rows, seen = [], set()
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        row = parse_line(line)
        if row and row["test_key"] not in seen:
            seen.add(row["test_key"])
            rows.append(row)
    return rows


# ---------------------------------------------------------------- analysis
def _round(x):
    if x is None:
        return None
    return round(x, 2) if abs(x) < 1000 else round(x)


def _compare(value, low, high):
    if low is not None and value < low:
        return "low"
    if high is not None and value > high:
        return "high"
    return "normal"


def _explain(status, info, name, value, unit, low, high, note):
    unit_txt = f" {unit}" if unit else ""
    if low is not None and high is not None:
        rng = f"{_fmt(low)}–{_fmt(high)}{unit_txt}"
    elif high is not None:
        rng = f"up to {_fmt(high)}{unit_txt}"
    elif low is not None:
        rng = f"{_fmt(low)}{unit_txt} or above"
    else:
        rng = None

    if info is None:
        if status == "unknown":
            return (f"{name} is not in HealthDecode's glossary and no reference range was given, "
                    "so it cannot be compared. Ask your doctor what this result means for you.")
        what = "outside" if status != "normal" else "within"
        return (f"Your value of {_fmt(value)}{unit_txt} is {what} the reference range ({rng}) printed on your report. "
                "Ask your doctor what this means for you.")

    parts = [f"{info['name']} measures {info['what']}."]
    if status == "unknown":
        parts.append(f"Your value is {_fmt(value)}{unit_txt}, but it could not be compared because "
                     + (note or "the unit was not recognised for this test") + ".")
        return " ".join(parts)
    parts.append(f"Your value is {_fmt(value)}{unit_txt}"
                 + (f" and the reference range is {rng}." if rng else "."))
    if status == "normal":
        parts.append("This is within the reference range.")
    elif status == "low":
        parts.append("This is below the reference range. " + info["low"])
    else:
        parts.append("This is above the reference range. " + info["high"])
    if status != "normal":
        parts.append("A result outside the range is not a diagnosis; many everyday factors can affect it. "
                     "Please discuss it with your doctor.")
    return " ".join(parts)


def _fmt(x):
    x = _round(x)
    return f"{x:,}" if isinstance(x, int) or (isinstance(x, float) and x.is_integer() and abs(x) >= 1000) else str(x)


def analyze_item(item, sex=None):
    name = item["name"]
    value = item["value"]
    unit = item.get("unit")
    key = item.get("test_key")
    if not key:
        key, _ = find_test(name)
    info = TESTS.get(key) if key else None
    shown_name = info["name"] if info else name
    norm_unit = normalize_unit(unit) if unit else None

    ref_low, ref_high = item.get("ref_low"), item.get("ref_high")
    ref_source, note, status = None, None, "unknown"

    if ref_low is not None or ref_high is not None:
        ref_source = "report"
        status = _compare(value, ref_low, ref_high)
    elif info:
        ranges = info["ranges"]
        lo, hi = ranges.get(sex or "general", ranges["general"])
        factor = None
        if norm_unit is None:
            factor = 1
            note = f"no unit was given, so {info['unit']} was assumed"
        elif norm_unit in info["units"]:
            factor = info["units"][norm_unit]
        if factor is None:
            note = f"the unit '{unit}' is not one we can convert for this test (expected {info['unit']})"
        else:
            # factor converts the user's unit -> default unit; ranges convert the other way
            ref_low = None if lo is None else lo / factor
            ref_high = None if hi is None else hi / factor
            ref_source = "default"
            status = _compare(value, ref_low, ref_high)
            if info.get("note") and status != "unknown":
                note = (note + "; " if note else "") + info["note"]
            if not unit:
                unit = info["unit"]

    ref_low, ref_high = _round(ref_low), _round(ref_high)
    explanation = _explain(status, info, shown_name, value, unit, ref_low, ref_high, note)
    return {
        "test_key": key, "name": shown_name, "category": info["category"] if info else None,
        "value": value, "unit": unit, "ref_low": ref_low, "ref_high": ref_high,
        "ref_source": ref_source, "status": status, "explanation": explanation, "note": note,
    }


def analyze_items(items, sex=None):
    results = [analyze_item(it, sex) for it in items]
    summary = {"total": len(results), "normal": 0, "low": 0, "high": 0, "unknown": 0}
    for r in results:
        summary[r["status"]] += 1
    summary["needs_review"] = summary["low"] + summary["high"]
    return results, summary


def glossary():
    """Public list of tests we know (for the frontend's Medical glossary page)."""
    out = []
    for key, t in TESTS.items():
        out.append({
            "test_key": key, "name": t["name"], "category": t["category"], "unit": t["unit"],
            "what_it_measures": t["what"], "if_low": t["low"], "if_high": t["high"],
            "typical_range": {k: {"low": v[0], "high": v[1]} for k, v in t["ranges"].items()},
            "note": t["note"],
            "translations": translations_for(key, t["category"]),
        })
    return out


__all__ = ["parse_text", "analyze_items", "analyze_item", "glossary", "DISCLAIMER"]
