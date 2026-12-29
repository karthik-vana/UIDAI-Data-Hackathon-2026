# Samaveshi Aadhaar verification report

**29 December 2026 · Independent planning study**

[Open Vercel](https://samaveshi-aadhaar-kv.vercel.app) · [Open Netlify](https://samaveshi-aadhaar-kv.netlify.app) · [View tested code](https://github.com/karthik-vana/UIDAI-Data-Hackathon-2026/tree/59a073022a188485018a46d0bb76a65a8fc702c4) · [Run log](https://github.com/karthik-vana/UIDAI-Data-Hackathon-2026/actions/runs/52448875446/job/162249796363)

The dashboard supports review of historical aggregates and locally supplied totals. It has no live connection to UIDAI. Its estimates need prospective validation before staffing decisions. No field impact, savings, fraud detection or individual coverage determination has been established.

## CSV release · 29 December

On Coverage, Forecast or Quality checks, use **Import CSV**. Check the region first. Download the example or paste two columns headed `date,count`. Use UTF-8, whole counts without thousands separators and one daily total per date. The preview shows the period, sum and missing days. Resolve ambiguous dates before applying the totals. Cancel and Escape preserve the previous series. Use Clear CSV to restore the historical data.

Local file checks validate format and arithmetic. They cannot establish provenance. Never enter individual records. A forecast needs 21 or more observations within the latest 61 days. Each unusual-volume check needs 14 earlier reports. Short histories remain available for inspection and export. The underlying activity data, coverage rates and model are unchanged.

## Earlier dashboard changes · 26 December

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

- All 18 JavaScript tests and five Python tests passed at [59a0730](https://github.com/karthik-vana/UIDAI-Data-Hackathon-2026/commit/59a073022a188485018a46d0bb76a65a8fc702c4). The same workflow ran Chrome journeys at 320, 390, 768, 1024 and 1366 CSS pixels, including the dialog at 320 × 480. The checks cover keyboard operation, file selection, paste, invalid rows, date order, cancel, replace, clear, historical data restoration, CSV round trips and loading failures.
- Automated axe checks passed on the primary views and import dialogs at the smallest and largest widths. Manual screen-reader checks, physical-device testing and native file-monitor permissions remain open. No formal accessibility certification is claimed.
- Live Netlify accepted the [India sample](https://samaveshi-aadhaar-kv.vercel.app/release/India.csv) with 79 dates, 43 gaps and 4,041,308 enrolments. Live Vercel blocked a duplicate date. After correction it showed 74,989 and 76,493 on the first two dates, with a sum of 151,482 and no forecast. Clearing restored the historical series.
- The nine dashboard assets on each host returned HTTP 200 and matched the repository byte for byte. Git tree `56b3041e3b29d95c30ecc6d94f7cc026b93d88a1` contains 154,640 uncompressed bytes. With gzip requested, measured response bodies totalled 58,092 bytes on Vercel and 57,145 bytes on Netlify. [Build evidence](https://samaveshi-aadhaar-kv.vercel.app/release/verification.json) includes the hashes and local Chromium timings. Local timings exclude public network latency. Its base commit identifies the revision before the CSV patch.
- Both hosts use direct deployments. Future Git pushes require a separate deployment unless an integration is configured. The private fallback remains at the earlier release. The latest public deployment checks cover Vercel and Netlify only.

| Public host | CSV release | Prior release |
| --- | --- | --- |
| Vercel | `dpl_Fw1yp5a31KQmW11yhaskj1RXvxXR` | `dpl_CqhhNj3V9ZPsZKp5gAzDBw4VSVCY` |
| Netlify | `6b333627ed37a731e7780fa2` | `6b2f9c07869476c18c1b91c1` |

## Rollback

1. Restore the prior deployment in Vercel and republish the prior deployment in Netlify using the IDs above. This restores the earlier, stricter CSV format and removes the preview step.
2. Alternatively, check out `a20da5ebbcb96653a9073d8e9f289a84edcecdda` in a separate directory. Review the changes, run the tests and publish only its `web/` folder. Preserve Git history. Keep raw archives, credentials and pickle files out of public deployments.
3. Check both URLs against the chosen revision. Verify coverage navigation, the forecast schedule, quality review exports and a dated aggregate sample. If a data integrity problem remains, suspend the affected release pending verification.
