# Samaveshi Aadhaar verification report

**26 December 2026 · Independent planning study**

[Open Vercel](https://samaveshi-aadhaar-kv.vercel.app) · [Open Netlify](https://samaveshi-aadhaar-kv.netlify.app) · [View tested code](https://github.com/karthik-vana/UIDAI-Data-Hackathon-2026/tree/2fb4f4f2b029272204700e1b78b6746141bb2b67) · [Run log](https://github.com/karthik-vana/UIDAI-Data-Hackathon-2026/actions/runs/51936917439/job/160578470962)

The dashboard supports review of historical aggregates and locally supplied totals. It has no live connection to UIDAI. Its estimates need prospective validation before staffing decisions. No field impact, savings, fraud detection or individual coverage determination has been established.

## What changed

- Reproduced a crash in the previous release. Selecting a region and pressing **Show all regions** rendered the detail view again, then tried to focus a missing search field. The return action now restores the ranking, filter and keyboard focus.
- Added a semantic ranking table, map arrow navigation and a reset control. Search filters dim other areas on the map. Region selection carries across all three views.
- Added dated forecast comparisons, recent reporting completeness, a daily shortfall column, capacity reset and export of scenario inputs. A blank or invalid capacity disables export.
- Added a review checkbox on flagged totals and CSV review status. Marks are local to this tab and series. Switching views preserves them. Changing the series, clearing a CSV, changing region or refreshing discards them.
- The public build consists solely of nine static files. The optional Flask server and its changed API contracts are documented in [README.md](README.md#compatibility-and-release). No archived model was executed.

## Data audit

1. **Original file.** The repository ZIP passes its container check. Its only CSV stops at exactly 1,048,576 bytes, with four fields in the final record instead of seven. It contains 23,016 complete data rows over 26–28 October 2025, including 113 exact repeats. After line-ending normalisation it is a prefix of the full second shard.
2. **Replacement.** The [hackathon](https://event.data.gov.in/challenge/uidai-data-hackathon-2026/) identifies the programme. The three enrolment shards used here came from [a pinned public copy](https://github.com/deeptalon/UIDAI_Data_Hackathon_2026/tree/c6a568e86fd072eca3754c9bc88693c588668bed). All three Git blob IDs also matched [a second pinned copy](https://github.com/YASH-DHADGE/UIDAI-DATA-Hackathon/tree/8cbbdff2cb75453eeccfec4d3d113f230955b9b2). Agreement across copies cannot establish that upstream data is complete. The [rebuild script](tools/build_data.py) pins the input hashes.
3. **Cleaning.** Of 1,006,029 input rows, 22,957 exact duplicates, 3,330 earlier rows and 21 unrecognised region rows were excluded, leaving 979,721. Identical rows could represent separate activity. The script normalises case, spacing, ampersands, merged territories and aliases such as Orissa, Pondicherry and West Bangal. It retains reporting dates from 1 September 2025, including month starts. Age-band totals are summed by state and day. National totals include reporting areas only. There are 79 national dates out of 122 through 31 December. An absent observation is unknown. Reporting gaps and batching can affect comparisons.
4. **Coverage.** The [UIDAI report](https://www.uidai.gov.in/images/AadhaarSaturationReport.pdf) retrieved during this review matched the pinned 30 June 2026 extract. The link can change. See the [saved figures](tools/coverage-2026-06.txt) and PDF digest in the README. The published national estimate is 94.59%. Nineteen areas fall below it. The national holder estimate is three higher than the sum of the regional figures. The app retains the published estimate. Estimates above 100% can reflect migration and denominator differences.
5. **Geography.** The [Survey of India boundaries distributed by NWIC](https://nwdp.nwic.gov.in/dataset/state-boundary) and the coverage table match all 36 state and union territory codes. Regeneration reproduced both JSON assets byte for byte. Boundaries are simplified for display. No district ranking is shown because consistent district population denominators were unavailable.

## Forecast evidence

Each estimate uses prior reports only. The deployed weekday regression uses up to 56 reports, shrinks weekday effects towards the median and caps extreme training values. The baseline repeats the last observed value for the weekday. MAE is mean absolute error in enrolments per observed day. WAPE is the sum of absolute errors divided by total observed volume. Lower values are better.

| National test period in 2025 | Reports | Model MAE | Baseline MAE | Model WAPE | Baseline WAPE |
| --- | ---: | ---: | ---: | ---: | ---: |
| 21 Oct – 19 Nov, primary | 30/30 | 26,849 | 31,351 | 58.2% | 68.0% |
| 3 Oct – 1 Nov | 19/30 | 28,213 | 31,644 | 67.2% | 75.4% |
| 2 Nov – 1 Dec | 19/30 | 23,374 | 37,671 | 42.9% | 69.2% |
| 2 Dec – 31 Dec | 11/30 | 26,232 | 37,741 | 39.4% | 56.6% |

The three additional periods do not overlap one another. They can overlap the primary period. Missing days are excluded from scoring. The sparse December result cannot demonstrate that real-world accuracy improved. The primary national error is high. Illustrative ranges use the 80th percentile of absolute primary test errors and have no guaranteed probability of coverage.

The model beat the baseline on 26 of 31 eligible primary series, including India. The baseline was better in Arunachal Pradesh, Gujarat, Maharashtra, Rajasthan and Sikkim. Six territories lacked an eligible primary test. A separately fitted weekday-median candidate lost all three additional national tests and improved only 11 of 102 scored regional windows. We kept the deployed model. The [comparison test](tests/backtest.mjs) reproduces this experiment on CPU. No external training service or paid inference was used.

**Scenario check.** The built-in forecast runs from 1 to 30 January 2026. At 50,000 daily appointments both live sites showed nine days over capacity, 19,563 extra appointments in total and a maximum daily shortfall of 3,142. These are historical model outputs. The quality view flagged five of 65 eligible national reports. A flag asks staff to verify the source, check for a delayed batch, closure or camp and record the review. No labelled outcomes were available to estimate false positive or fraud detection rates.

## Test and release evidence

- All 14 JavaScript and five Python tests passed, including data joins, forecast horizon, missing dates, anomalous counts, CSV validation, input boundaries and Flask parity. The read-only GitHub workflow also ran the browser suite.
- Chrome completed the tested journeys at 320, 390, 768, 1024 and 1366 CSS pixels. The initial ranking appeared after 157, 129, 131, 134 and 116 ms respectively on the CI runner's local server. These single-run measurements exclude public network conditions. They are not field performance scores.
- Automated axe scans found zero rule violations on the three principal views at 320 and 1366 px. Keyboard selection, reset, sorting, search, report review, export, invalid CSV, local CSV, failed map loading and failed data recovery were exercised. Manual screen-reader testing, full WCAG 2.2 AA certification, physical-device testing and end-to-end file monitoring with native OS permissions remain open.
- All nine files on each public host returned HTTP 200 and matched the repository bytes. The build totals 146,653 bytes before compression. With gzip requested, the measured response bodies for all files totalled 55,679 bytes on Vercel and 54,760 on Netlify. Tests of the live sites included region navigation, capacity calculations, review marking and the five-row flagged CSV download.
- The tested web directory has Git tree ID `4deca39cd7fa0a3efe9bfbe0588e3853b71e5902`. The private fallback published the identical directory. Its signed-out URL reached the ChatGPT sign-in screen. A signed-in production session on the private site was not verified.

| Hosting target | Published deployment |
| --- | --- |
| Vercel | `dpl_CqhhNj3V9ZPsZKp5gAzDBw4VSVCY` |
| Netlify | `6b2f9c07869476c18c1b91c1` |
| Owner-private fallback | `appgdep_6b2f9c1a427481918e375f7ea44e0de1` |

The project is on the review branch `feature/samaveshi-planning`. Main remains unchanged. Direct deployments do not automatically publish new GitHub commits. Free hosting quotas apply. Future releases should run the workflow, check all provider settings and publish only the tested web directory to each host. Never upload raw archives, secrets or serialized models.

## Rollback

1. On Vercel restore the previous deployment `dpl_BFZTvc9saE1mo3EmbsLNPtRniczH`. On Netlify republish `6b2f73f26c011db4e4868893`. On the private fallback restore version 2 with its existing access settings. Use these only if the older version is appropriate, as it contains the navigation bug.
2. Alternatively, check out the previous repository revision `01add0f2350dc065528d1c1c7d6a987d4115acbc` in a separate directory, review the code, run its tests and redeploy the verified static directory. Keep the review history intact.
3. Confirm the intended URLs and access settings, compare the files to the selected revision and recheck navigation, the 30-day schedule and review exports. If data integrity is in doubt, take the affected release offline pending verification.
