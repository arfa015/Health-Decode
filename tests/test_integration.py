"""Profile tags and the Ask HealthDecode endpoints used by the frontend."""


def _save(client, headers, title, value, profile=None, name="Hemoglobin", unit="g/dL"):
    body = {"title": title, "items": [{"name": name, "value": value, "unit": unit}]}
    if profile:
        body["profile"] = profile
    r = client.post("/api/reports", json=body, headers=headers)
    assert r.status_code == 201, r.get_json()
    return r.get_json()["report"]


def test_profile_defaults_to_self_and_filters_lists_and_trends(client, auth):
    headers, _ = auth
    assert _save(client, headers, "Mine", 10)["profile"] == "Self"
    assert _save(client, headers, "Mum", 14, profile="mother")["profile"] == "Mother"
    assert client.get("/api/reports", headers=headers).get_json()["total"] == 2
    mine = client.get("/api/reports?profile=Self", headers=headers).get_json()
    assert mine["total"] == 1 and mine["reports"][0]["title"] == "Mine"
    t = client.get("/api/reports/trends?test=hb&profile=Mother", headers=headers).get_json()
    assert [p["value"] for p in t["points"]] == [14]


def test_invalid_profile_rejected(client, auth):
    headers, _ = auth
    r = client.post("/api/reports", json={"profile": "Cousin", "items": [{"name": "Hb", "value": 12}]}, headers=headers)
    assert r.status_code == 400 and r.get_json()["error"]["details"]["field"] == "profile"


def test_ask_uses_users_own_values(client, auth):
    headers, _ = auth
    _save(client, headers, "March", 10)
    _save(client, headers, "June", 11.5)
    a = client.post("/api/ask", json={"question": "What does my haemoglobin result mean?"}, headers=headers).get_json()
    assert a["test_key"] == "hemoglobin" and "11.5" in a["answer"] and "below the reference range" in a["answer"]
    c = client.post("/api/ask", json={"question": "How has my Hb changed?"}, headers=headers).get_json()
    assert "1.5" in c["answer"] and "higher" in c["answer"]
    s = client.post("/api/ask", json={"question": "Summarise my latest report"}, headers=headers).get_json()
    assert "June" in s["answer"] and "1 outside" in s["answer"]
    sug = client.get("/api/ask/suggestions", headers=headers).get_json()["suggestions"]
    assert sug[0] == "Summarise my latest report" and any("Haemoglobin" in q for q in sug)


def test_ask_requires_login_and_question(client, auth):
    assert client.post("/api/ask", json={"question": "hb"}).status_code == 401
    headers, _ = auth
    assert client.post("/api/ask", json={"question": ""}, headers=headers).status_code == 400


def test_register_returns_token_and_profile_update(client):
    r = client.post("/api/auth/register", json={"name": "Asha Rao", "email": "asha@example.com", "password": "Secret123"})
    body = r.get_json()
    assert r.status_code == 201 and body["token"] and body["user"]["role"] == "patient"
    headers = {"Authorization": f"Bearer {body['token']}"}
    r = client.patch("/api/auth/me", json={"email": "asha.rao@example.com"}, headers=headers)
    assert r.status_code == 200 and r.get_json()["user"]["email"] == "asha.rao@example.com"


def test_trends_available_lists_tests_with_data(client, auth):
    headers, _ = auth
    _save(client, headers, "A", 10)
    _save(client, headers, "B", 12)
    _save(client, headers, "C", 95, name="Glucose", unit="mg/dL")
    tests = client.get("/api/reports/trends/available", headers=headers).get_json()["tests"]
    assert tests[0]["test_key"] == "hemoglobin" and tests[0]["reports"] == 2
    assert {t["test_key"] for t in tests} == {"hemoglobin", "glucose"}
    pts = client.get("/api/reports/trends?test=glucose", headers=headers).get_json()["points"]
    assert pts[0]["ref_low"] is not None and pts[0]["report_title"] == "C"
