"""Optional Flask server for existing WSGI deployments. Only web/ is public."""
from pathlib import Path
from statistics import median
from math import floor, sqrt
from datetime import date, timedelta
import json

from flask import Flask, jsonify, request

WEB = Path(__file__).resolve().parent / "web"
DATA = json.loads((WEB / "snapshot.json").read_text())
ORIGIN = date.fromisoformat(DATA["start"])
AREAS = DATA["areas"]
app = Flask(__name__, static_folder=str(WEB), static_url_path="")
app.config.update(MAX_CONTENT_LENGTH=1024)


@app.after_request
def harden(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/health")
def health():
    return jsonify(status="ok", coverage_as_of=DATA["report"], regions=len(AREAS)-1)


def estimate(series):
    train = series[-56:]
    values = sorted(y for _, y in train)
    centre = median(values)
    i, fraction = divmod(.9 * (len(values)-1), 1)
    cap = values[int(i)] + fraction * (values[int(i)+1] - values[int(i)])
    end = series[-1][0]
    for d in range(end+1, end+31):
        same = [min(y, cap) - centre for t, y in train if (d-t) % 7 == 0]
        y = floor(centre + sum(same)/(4+len(same)) + .5)
        yield {"date": (ORIGIN+timedelta(days=d)).isoformat(), "estimate": y}


@app.post("/classify")
@app.post("/predict")
@app.post("/detect_anomaly")
def analyse():
    payload = request.get_json(silent=True)
    required = {"region"}
    if request.path == "/detect_anomaly":
        required.add("total_enrollment")
    if not isinstance(payload, dict) or set(payload) != required:
        return jsonify(success=False, error="Expected only " + ", ".join(sorted(required))), 400
    code = payload["region"]
    if not isinstance(code, str) or code not in AREAS:
        return jsonify(success=False, error="Unknown region code"), 422
    region = AREAS[code]
    series = region["series"]
    common = dict(success=True, region=code, source="historical")
    if request.path == "/classify":
        gap = round(region["rate"] - AREAS["IN"]["rate"], 2)
        category = "below national" if gap < 0 else "above national" if gap > 0 else "national"
        return jsonify(**common, as_of=DATA["report"], category=category,
                       coverage_pct=region["rate"], difference_pp=gap)
    common["as_of"] = (ORIGIN + timedelta(days=series[-1][0])).isoformat()
    if request.path == "/predict":
        days = list(estimate(series))
        return jsonify(**common, predicted_enrollment=days[0]["estimate"], days=days)
    observed = payload["total_enrollment"]
    if type(observed) is not int or not 0 <= observed <= 99999999:
        return jsonify(success=False, error="Expected a nonnegative integer up to 99999999"), 422
    recent = [y for _, y in series[-28:]]
    mid = median(recent)
    spread = max(1, sqrt(mid), 1.4826 * median(abs(y-mid) for y in recent))
    z = (observed-mid)/spread
    return jsonify(**common, is_anomaly=abs(z)>3, expected=mid, score=z)


if __name__ == "__main__":
    app.run(host="127.0.0.1", debug=False)
