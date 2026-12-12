"""Small helpers shared by the test files: sample files, token forging, HTTP shortcuts."""
import io
import time

import jwt

TEST_SECRET = "x" * 40          # fake secret used ONLY by the tests (never your real one)
WRONG_SECRET = "y" * 40

SAMPLE_LINES = [
    "Annual health panel",
    "Haemoglobin 10.5 g/dL 12.0 - 15.5",
    "Glucose (Fasting) 95 mg/dL 70 - 99",
    "Platelet Count 250,000 /uL 150000 - 450000",
    "Total Cholesterol 215 mg/dL < 200",
]


# ----------------------------------------------------------------- sample files
def make_text_pdf(lines=SAMPLE_LINES, pages=1):
    import pymupdf
    doc = pymupdf.open()
    for _ in range(pages):
        page = doc.new_page()
        y = 72
        for line in lines:
            page.insert_text((60, y), line, fontsize=12)
            y += 24
    data = doc.tobytes()
    doc.close()
    return data


def make_encrypted_pdf():
    import pymupdf
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((60, 72), "Haemoglobin 10.5 g/dL 12.0 - 15.5", fontsize=12)
    data = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, owner_pw="owner-pass-1", user_pw="user-pass-1")
    doc.close()
    return data


def _font(size):
    from PIL import ImageFont
    for name in ("arial.ttf", "Arial.ttf", "DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def make_image(lines=SAMPLE_LINES, fmt="PNG"):
    """Picture of a lab report. Works on Windows, macOS and Linux (no hard-coded font path)."""
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (1400, 80 + 60 * len(lines)), "white")
    draw = ImageDraw.Draw(img)
    font = _font(34)
    for i, line in enumerate(lines):
        draw.text((40, 40 + i * 60), line, fill="black", font=font)
    buf = io.BytesIO()
    img.save(buf, fmt)
    return buf.getvalue()


def make_scanned_pdf(lines=SAMPLE_LINES):
    """A PDF whose page is only a picture (no text layer), so the server must use OCR."""
    import pymupdf
    doc = pymupdf.open()
    page = doc.new_page(width=842, height=400)
    page.insert_image(page.rect, stream=make_image(lines))
    data = doc.tobytes()
    doc.close()
    return data


# ----------------------------------------------------------------- HTTP shortcuts
def upload(client, headers, data, name, path="/api/reports/upload", **form):
    body = {"file": (io.BytesIO(data), name), **form}
    return client.post(path, data=body, headers=headers, content_type="multipart/form-data")


def error_code(response):
    body = response.get_json(silent=True) or {}
    return (body.get("error") or {}).get("code")


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def register(client, email="asha@example.com", password="Secret123", name="Asha Rao"):
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.get_json()
    return r.get_json()["user"]


def login(client, email="asha@example.com", password="Secret123"):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.get_json()
    return r.get_json()


def new_user(client, email, name="Test User", password="Secret123"):
    """Register + log in. Returns (auth_headers, login_response_json)."""
    register(client, email=email, password=password, name=name)
    data = login(client, email=email, password=password)
    return bearer(data["token"]), data


def forge_token(user_id, secret=TEST_SECRET, algorithm="HS256", drop=(), **overrides):
    now = int(time.time())
    claims = {"sub": user_id, "role": "user", "jti": f"forged-{now}", "iat": now, "exp": now + 3600}
    claims.update(overrides)
    for key in drop:
        claims.pop(key, None)
    return jwt.encode(claims, None if algorithm == "none" else secret, algorithm=algorithm)


def hb_item(value=13.0, name="Hemoglobin"):
    return {"name": name, "value": value, "unit": "g/dL"}


def make_report(client, headers, title="Report", items=None, **extra):
    """Create a manual report and return its JSON. A tiny pause keeps created_at values distinct."""
    time.sleep(0.02)
    body = {"title": title, "items": items or [hb_item()], **extra}
    r = client.post("/api/reports", json=body, headers=headers)
    assert r.status_code == 201, r.get_json()
    return r.get_json()["report"]
