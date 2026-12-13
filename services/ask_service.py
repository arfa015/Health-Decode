"""Ask HealthDecode: answers plain-language questions about lab tests and the
user's own saved reports.

It is rule-based (no AI model): it recognises a test name in the question using the
same alias list the report parser uses, then answers from the built-in reference data
and from the user's saved results. Every answer stays educational.
"""
import re

from services import analysis_service as analysis
from services.reference_data import TESTS

DISCLAIMER_SHORT = ("Educational information only. HealthDecode does not diagnose conditions "
                    "or recommend treatment. Please discuss your results with your doctor.")

_SUMMARY_RX = re.compile(r"\b(summar|overview|my (latest |last )?report|explain my report|what.*(stand out|out of range|abnormal|flag))", re.I)
_RANGE_RX = re.compile(r"\b(reference range|normal range|ranges? (differ|vary)|what is a range)\b", re.I)
_CHANGE_RX = re.compile(r"\b(chang|trend|compare|over time|previous|last time|increas|decreas|went (up|down))", re.I)
_DOCTOR_RX = re.compile(r"\b(ask (my )?doctor|questions? (for|to ask)|doctor visit)\b", re.I)


def _fmt(value):
    if value is None:
        return "—"
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return f"{value:,}" if isinstance(value, int) and abs(value) >= 1000 else str(value)


def _range_text(result):
    low, high, unit = result.get("ref_low"), result.get("ref_high"), result.get("unit") or ""
    if low is not None and high is not None:
        return f"{_fmt(low)}–{_fmt(high)} {unit}".strip()
    if high is not None:
        return f"up to {_fmt(high)} {unit}".strip()
    if low is not None:
        return f"{_fmt(low)} {unit} or above".strip()
    return None


def _status_words(status):
    return {
        "low": "below the reference range",
        "high": "above the reference range",
        "normal": "within the reference range",
    }.get(str(status).lower(), "not compared with a range")


def _date(doc):
    d = doc.get("created_at") or doc.get("reportDate") or doc.get("createdAt")
    return d.strftime("%d %b %Y") if hasattr(d, "strftime") else "an earlier date"


def _title(doc):
    return doc.get("title") or doc.get("reportName") or "your report"


def _results_of(doc, imported_results):
    """Native reports keep results inline; imported ones keep them in testResults."""
    if "userId" in doc:
        out = []
        for r in imported_results(doc):
            key, _ = analysis.find_test(r.get("name") or "")
            out.append({**r, "test_key": key, "status": str(r.get("status", "")).lower()})
        return out
    return doc.get("results", [])


def _find_in(results, key):
    for r in results:
        if r.get("test_key") == key:
            return r
    return None


def answer(question, reports, imported_results):
    """reports: the user's reports, newest first. Returns a JSON-ready dict."""
    q = (question or "").strip()
    key, _ = analysis.find_test(q)
    latest = reports[0] if reports else None
    latest_results = _results_of(latest, imported_results) if latest else []

    # 1. A question about one specific test.
    if key:
        info = TESTS[key]
        parts = [f"{info['name']} measures {info['what']}."]
        mine = _find_in(latest_results, key) if latest else None

        if mine and _CHANGE_RX.search(q):
            history = []
            for doc in reports:
                r = _find_in(_results_of(doc, imported_results), key)
                if r:
                    history.append((doc, r))
            if len(history) >= 2:
                (new_doc, new), (old_doc, old) = history[0], history[1]
                try:
                    diff = float(new["value"]) - float(old["value"])
                    direction = "higher" if diff > 0 else "lower" if diff < 0 else "the same as"
                    change = f"{_fmt(abs(round(diff, 2)))} {new.get('unit') or ''}".strip()
                    parts.append(
                        f"Your most recent value ({_fmt(new['value'])} {new.get('unit') or ''}, {_date(new_doc)}) is "
                        + (f"{change} {direction} than" if diff else "the same as")
                        + f" the previous one ({_fmt(old['value'])} {old.get('unit') or ''}, {_date(old_doc)})."
                    )
                    parts.append("A change between two reports is a numerical comparison, not a health verdict: "
                                 "lab methods, timing and hydration can all move a number.")
                except (TypeError, ValueError):
                    pass
            else:
                parts.append("You only have one saved report with this test, so there is nothing to compare yet.")
        elif mine:
            rng = _range_text(mine)
            parts.append(
                f"In “{_title(latest)}” ({_date(latest)}) your value was {_fmt(mine.get('value'))} "
                f"{mine.get('unit') or ''}".rstrip()
                + (f", which is {_status_words(mine.get('status'))} ({rng})." if rng else ".")
            )
            status = str(mine.get("status", "")).lower()
            if status == "low":
                parts.append(info["low"])
            elif status == "high":
                parts.append(info["high"])
        else:
            parts.append("If it is low: " + info["low"])
            parts.append("If it is high: " + info["high"])
            if latest:
                parts.append("This test was not found in your latest saved report.")
        if info.get("note"):
            parts.append(info["note"])
        return {"answer": " ".join(parts), "test_key": key,
                "report_id": str(latest["_id"]) if mine else None, "disclaimer": DISCLAIMER_SHORT}

    # 2. Summary of the latest report.
    if _SUMMARY_RX.search(q):
        if not latest:
            return {"answer": "You have no saved reports yet. Upload a report or enter values on the Analyze page, "
                              "then ask again for a summary.", "test_key": None, "report_id": None,
                    "disclaimer": DISCLAIMER_SHORT}
        flagged = [r for r in latest_results if str(r.get("status")).lower() in ("low", "high")]
        normal = [r for r in latest_results if str(r.get("status")).lower() == "normal"]
        parts = [f"Your latest report, “{_title(latest)}” ({_date(latest)}), has {len(latest_results)} values: "
                 f"{len(normal)} within the reference range and {len(flagged)} outside it."]
        if flagged:
            parts.append("Outside the range: " + "; ".join(
                f"{r.get('name')} {_fmt(r.get('value'))} {r.get('unit') or ''} ({_status_words(r.get('status'))})".replace("  ", " ")
                for r in flagged[:8]) + ".")
            parts.append("Ask about any of these by name (for example “What does my "
                         f"{flagged[0].get('name')} result mean?”) for a plain-language explanation.")
        else:
            parts.append("Nothing was outside the reference ranges printed on, or assumed for, this report.")
        return {"answer": " ".join(parts), "test_key": None, "report_id": str(latest["_id"]),
                "disclaimer": DISCLAIMER_SHORT}

    # 3. General questions.
    if _RANGE_RX.search(q):
        text = ("A reference range is the span of values seen in most healthy people tested by that laboratory. "
                "Ranges differ between labs, methods, age and sex, which is why HealthDecode uses the range "
                "printed on your report whenever there is one. Being slightly outside a range is common and "
                "is not a diagnosis on its own.")
        return {"answer": text, "test_key": None, "report_id": None, "disclaimer": DISCLAIMER_SHORT}

    if _DOCTOR_RX.search(q):
        text = ("Useful questions to bring: Which of these results matter most for me? Could anything (food, "
                "medicines, timing, hydration) have affected them? Do any need repeating or follow-up tests? "
                "How do they compare with my previous reports? On a report's results page you can tick markers "
                "and questions and print a Doctor Visit Brief.")
        return {"answer": text, "test_key": None, "report_id": None, "disclaimer": DISCLAIMER_SHORT}

    examples = ", ".join(TESTS[k]["name"] for k in ("hemoglobin", "glucose", "cholesterol", "tsh"))
    return {"answer": "I can explain lab tests by name (for example " + examples + "), summarise your latest "
                      "report, compare a test across your reports, or explain reference ranges. "
                      "Try asking “Summarise my latest report”.",
            "test_key": None, "report_id": None, "disclaimer": DISCLAIMER_SHORT}


def suggestions(reports, imported_results):
    """Question ideas based on the user's latest report."""
    out = ["Summarise my latest report"]
    if reports:
        results = _results_of(reports[0], imported_results)
        flagged = [r for r in results if str(r.get("status")).lower() in ("low", "high")]
        for r in (flagged or results)[:3]:
            out.append(f"What does my {r.get('name')} result mean?")
        if len(reports) > 1 and results:
            out.append(f"How has my {(flagged or results)[0].get('name')} changed?")
    out += ["What is a reference range?", "What should I ask my doctor?"]
    seen, unique = set(), []
    for s in out:
        if s not in seen:
            seen.add(s)
            unique.append(s)
    return unique[:6]
