import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import evaluation


class EvaluationLoaderTests(unittest.TestCase):
    def test_missing_metrics_file_returns_unavailable(self):
        with tempfile.TemporaryDirectory() as folder:
            missing = Path(folder) / "metrics.json"
            with patch.object(evaluation, "METRICS_FILE", missing):
                result = evaluation.get_metrics()
            self.assertFalse(result["available"])
            self.assertIn("No evaluation metrics file found", result["message"])

    def test_valid_metrics_file_returns_payload(self):
        with tempfile.TemporaryDirectory() as folder:
            metrics_path = Path(folder) / "metrics.json"
            metrics_path.write_text(json.dumps({"samples": 10, "mae": 4.2}), encoding="utf-8")
            with patch.object(evaluation, "METRICS_FILE", metrics_path):
                result = evaluation.get_metrics()
            self.assertTrue(result["available"])
            self.assertEqual(result["samples"], 10)
            self.assertEqual(result["mae"], 4.2)

    def test_invalid_json_returns_unavailable(self):
        with tempfile.TemporaryDirectory() as folder:
            broken = Path(folder) / "metrics.json"
            broken.write_text("{not valid json", encoding="utf-8")
            with patch.object(evaluation, "METRICS_FILE", broken):
                result = evaluation.get_metrics()
            self.assertFalse(result["available"])
            self.assertIn("invalid JSON", result["message"])


if __name__ == "__main__":
    unittest.main()
