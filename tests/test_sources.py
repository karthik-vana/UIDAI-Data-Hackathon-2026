"""Review source joins without loading archived models or external data."""
from pathlib import Path
import json, unittest
from tools.build_data import coverage, norm, CODES, NAMES

class SourceTests(unittest.TestCase):
    def test_coverage_matches_pinned_extraction(self):
        snapshot=json.loads(Path("web/snapshot.json").read_text())
        self.assertEqual(len(set(map(norm,NAMES))),36)
        self.assertEqual(len(set(CODES)),36)
        for code,row in coverage().items():
            actual=snapshot["areas"][code]
            self.assertEqual(row,{k:actual[k] for k in row})
        self.assertEqual(sum(a["rate"]<94.59 for a in snapshot['areas'].values()),19)
        self.assertEqual(snapshot['retained'],979721)
        self.assertEqual(snapshot['areas']['IN']['series'][-1], [121,119203])

    def test_source_normalisation(self):
        self.assertEqual(norm("Jammu & Kashmir"),norm("JAMMU AND KASHMIR"))
        self.assertEqual(norm("Andaman & Nicobar Islands"),norm("Andaman and Nicobar Islands"))
        self.assertNotIn(norm("100000"),map(norm,NAMES))
