import unittest, subprocess, json
from app import app, AREAS


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_static(self):
        for path in ("/", "/health", "/app.js", "/snapshot.json", "/india.json"):
            with self.client.get(path) as r:
                self.assertEqual(r.status_code, 200)
                self.assertEqual(r.headers["X-Content-Type-Options"], "nosniff")
        for path in ("/app.py", "/Dataset.zip", "/demand_forecast_model.pkl", "/.git/config"):
            self.assertEqual(self.client.get(path).status_code, 404)

    def test_contract(self):
        for payload in (None, [], {"region": "AP", "id": 1}, {"month": 4}, {"region": []}, {"region": "??"}):
            self.assertIn(self.client.post("/predict", json=payload).status_code, [400,422])
        for y in (False, -1, 100000000, 2.5, "100"):
            r = self.client.post("/detect_anomaly", json=dict(region="AP",total_enrollment=y))
            self.assertEqual(r.status_code,422)
        self.assertEqual(self.client.post("/predict",json={"region": "a"*2000}).status_code,413)
        self.assertEqual(self.client.post("/classify",json=dict(region="NL")).json["difference_pp"],-32.18)

    def test_api_browser_parity(self):
        js = """import {forecast,check,iso} from './web/analytics.js';
        import {readFileSync} from 'node:fs';
        const results={};
        for (const [c,{series}] of Object.entries(JSON.parse(readFileSync('web/snapshot.json')).areas)){
          results[c]=[forecast(series).days.map(({d,y})=>({date:iso(d),estimate:y})),check(series,1357).flag];
        }
        console.log(JSON.stringify(results));"""
        expected = json.loads(subprocess.check_output(["node","--input-type=module","-e",js]))
        for code in AREAS:
            self.assertEqual(self.client.post("/predict",json=dict(region=code)).json["days"],expected[code][0])
            self.assertEqual(self.client.post("/detect_anomaly",json=dict(region=code,total_enrollment=1357)).json["is_anomaly"],expected[code][1])
