# Samaveshi Aadhaar

An independent planning dashboard by Karthik Vana, Raghu Engineering College. This extends the UIDAI Data Hackathon 2026 project. It has no official UIDAI affiliation and performs no identity or eligibility checks.

[Open on Vercel](https://samaveshi-aadhaar-kv.vercel.app) · [Open on Netlify](https://samaveshi-aadhaar-kv.netlify.app)

[Read the December 2026 verification report](RELEASE.md) for the data audit, test measurements, limitations and deployment records.

## Start here

1. **Coverage** compares 36 states and union territories against the published national estimate. Search by name or map code, order the ranking, select an area and export the current view. The map dims regions outside the filter. Use the arrow keys to move through the map and Enter or Space to select. Returning to the ranking restores the search and sort settings. Use the list for small islands and keyboard navigation.
2. **Forecast** calculates a 30-day scenario from the last observation. Change daily capacity to see extra appointments by date. The export includes the scenario and estimated shortfalls. Expand the recent tests to compare three periods where enough history exists. The default forecast covers 1–30 January 2026 and is a historical example. Check errors before using estimates.
3. **Quality checks** flag unusual totals using only earlier reports. Enter a new aggregate to see an immediate check or import daily totals. Check the original report before marking it reviewed. Export the queue before changing regions or data, or refreshing the page. Those actions clear the marks. Supported browsers expose an optional file monitor. It checks the chosen file for changes every 15 seconds while this tab is visible on Quality checks. There is no connected UIDAI live stream.

## Run and verify

The deployed app uses only the static files under `web/`. All code, boundaries, icons and aggregates are local. No API key, remote inference, billing setup or build step is required. Serve the directory using HTTP. Opening the HTML directly from disk may block modules.

```sh
python3 -m http.server 8000 --directory web --bind 127.0.0.1
```

Open http://127.0.0.1:8000 in a browser. Use Node.js 22+ and Python 3.12 for the automated checks.

```sh
node --check web/app.js
node --test tests/*.mjs
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m unittest discover -s tests -v
```

The Python tests compare Flask results with JavaScript for all 36 regions and India. GitHub Actions runs these tests and checks Chrome at five viewport widths on pushes and pull requests. To run the browser tests locally, keep the local server above running in another terminal and use a machine with Chrome installed.

```sh
npm install --ignore-scripts --no-fund --no-audit --no-save --package-lock=false playwright@1.56.1 axe-core@4.11.1
node tests/browser.cjs
```

## Bring your own aggregate data

1. Select a region and choose **Import CSV** from Coverage, Forecast or Quality checks. Files contain no region identifier, so check the region shown at the top. The example uses that region's dated historical aggregates.
2. Choose a UTF-8 file up to 100 KB or use **Paste data** to paste two spreadsheet columns. Use only approved, non-personal daily aggregates. Do not supply identifiers or biometrics. The first line must contain the headers `date` and `count` in that order. CSV, semicolon and tab separators are supported. Save workbooks as CSV first.
3. Use YYYY-MM-DD for dates where possible. For day-first or month-first dates, select the correct order if the file is ambiguous. Use one count per day with one to eight digits and no thousands separators. Verify the preview dates, total and missing days. **Apply totals** replaces the active series and clears prior review marks. Cancel keeps the previous series.
4. **Daily CSV** downloads all loaded reports in import format. The forecast and review exports have extra analysis columns and are not input files. **Replace CSV** lets you review a different file. **Clear CSV** restores the historical series.

The importer accepts 1–1,096 distinct dates. A forecast requires at least 21 observations within the most recent 61 days. Anomaly screening begins with report 15. Short files show the supplied totals without inventing missing dates. The app checks file structure and arithmetic. The original source and region of user-supplied data require independent verification.

```csv
date,count
2025-10-01,213
2025-10-02,184
```

Files are processed in tab memory. Clearing the CSV, changing regions or reloading clears the series. Changes to local activity never alter published coverage. Gaps stay unknown. Anomalies require a human review of source data, reporting delays, closures and camps.

## Evidence and limitations

- The [UIDAI saturation report](https://www.uidai.gov.in/images/AadhaarSaturationReport.pdf) changes over time. The 30 June 2026 extraction in `tools/coverage-2026-06.txt` is the pinned input. Its PDF SHA-256 was `cfe742349246e013366e3404fe16ed3868102e8f7f316255302251d54d7a4c4e`. Estimated living holders divided by projected population gives 94.59% nationally. The reported national numerator is three above the sum of reported state numerators. The dashboard preserves these published values. Address and population differences can produce estimates above 100%.
- Coverage comparisons are in percentage points. They flag areas for local review. They cannot identify individuals, prove unmet demand or support district rankings without consistent denominators.
- The [Survey of India boundaries via NWIC](https://nwdp.nwic.gov.in/dataset/state-boundary) retain the national projected coordinate system. The app uses a simplified outline for display. See [NWIC usage conditions](https://nwdp.nwic.gov.in/footer/copyrightPolicy). Icons use the [Lucide licences](web/icons-LICENSE.txt).
- The original `Dataset.zip` is a 1 MiB partial CSV across only 26–28 October 2025 with a cut-off final record. Its text matches the start of the second full shard after normalising line endings. The original model files have no reproducible training pipeline in this revision. They are retained as historical assets, excluded from the public build and never unpickled.
- The published aggregate series is derived from [hackathon enrolment data](https://event.data.gov.in/challenge/uidai-data-hackathon-2026/) using a [pinned public mirror](https://github.com/deeptalon/UIDAI_Data_Hackathon_2026/tree/c6a568e86fd072eca3754c9bc88693c588668bed). All three source blobs match a [second mirror](https://github.com/YASH-DHADGE/UIDAI-DATA-Hackathon/tree/8cbbdff2cb75453eeccfec4d3d113f230955b9b2). Neither mirror is a live government feed.
- We removed 22,957 identical rows from 1,006,029, reconciled spelling variants, excluded 3,330 records dated before 1 September 2025 and discarded 21 records with the unrecognised state value `100000`. Dates on the first day of a month in the retained period are included. The 979,721 retained rows cover 79 distinct dates from September through December 2025. We sum the three age columns by reported state and date. Missing states and possible batched reporting can distort totals. Identical rows may in some cases be genuine repeats. Some district labels conflict with state labels. No district claims are made.

## Statistical methods

The browser fits a small regularised weekday regression on up to 56 recent reports. The centre is the median. Each weekday effect is the sum of deviations from that centre, after capping observations at the 90th percentile, divided by the weekday sample count plus four. Values are rounded to whole counts. Spike flags start at 125% of the latest 28-report median, rounded up with a minimum of one. Demand is conditional on reporting. The model does not predict closures, campaigns or reporting outages.

The primary 30-day chronological test uses the latest window ending on a report with at least 28 reports in that window and 28 earlier observations. Additional tests step back from the final date in three disjoint 30-day blocks, retaining those with 28 or more prior reports. These can overlap the primary test. Scores for incomplete windows cover only the reporting dates. The India test uses 21 October through 19 November 2025. Model WAPE was **58.2%**, compared with **68.0%** for the last available matching weekday. This is high error. The model loses to the baseline in some regions. Compare each region's results before drawing conclusions. MAE averages absolute daily errors. WAPE divides total absolute error by total actual counts. Illustrative ranges use the 80th percentile of absolute test errors. They are not calibrated prediction intervals. No results are displayed for unavailable tests.

Quality flags compare the current count with the median of the preceding 14 to 28 observations. The scale is the largest of 1, the square root of the median and 1.4826 times the median absolute deviation. A difference exceeding three scale units triggers review. Flags do not establish fraud. No field impact or cost savings have been demonstrated.

## Regenerate the snapshots

Use the three original CSV shards from the pinned mirror. Remove the common filename prefix `api_data_aadhar_enrolment_` and place them in a local `research/` directory. Save [the NWIC GeoJSON download](https://nwdp.nwic.gov.in/dataset/dd960900-34cc-4486-a95c-83200d2f2c7b/resource/f039e721-132c-4a24-9e5e-07af03064b4d/download/state_nwic_geojson.zip) there as `states.zip`. Install pandas and GDAL with ogr2ogr for this offline step. Run `python3 tools/build_data.py research`. The script checks all four inputs by SHA-256 and stops if their revisions differ. Review the dates, labels, geometry and evaluation assumptions before adopting a new source version.

## Compatibility and release

The optional Flask entry point serves the same dashboard with debug disabled. Start it with `.venv/bin/gunicorn app:app`. Only this WSGI option exposes the POST routes. The client-side application on Vercel and Netlify does not require a Python server. Old requests with arbitrary derived feature fields are intentionally rejected. Clients must migrate to the following JSON contracts.

| Route | Request | Result |
| --- | --- | --- |
| GET /health | None | Data date and region count |
| POST /classify | {"region":"AP"} | Coverage and difference from India |
| POST /predict | {"region":"AP"} | 30 historical scenario estimates and first-day value |
| POST /detect_anomaly | {"region":"AP","total_enrollment":3456} | Review flag, expected count and robust score |

Use keys from `web/snapshot.json`. IN denotes the country. The server rejects extra keys, malformed types and oversized payloads. Public releases should publish only `web/`. The root Vercel and Netlify configurations set this directory. Existing Render infrastructure was left unchanged. For rollback steps and the last known deployment IDs, see [the release record](RELEASE.md#rollback).

Before any operational rollout, obtain an authorised current feed, review data rights and geography, validate date completeness and forecast accuracy prospectively, and establish monitoring and local decision review.
