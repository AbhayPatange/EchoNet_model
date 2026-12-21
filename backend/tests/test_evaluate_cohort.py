from pathlib import Path
import sys
import unittest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from scripts.evaluate_cohort import calculate_clinical_metrics


class EvaluateCohortTests(unittest.TestCase):
    def test_perfect_predictions(self):
        y = [35.0, 45.0, 55.0, 65.0]
        metrics = calculate_clinical_metrics(y, y)
        self.assertEqual(metrics["MAE"], 0.0)
        self.assertEqual(metrics["RMSE"], 0.0)
        self.assertEqual(metrics["Pearson_r"], 1.0)
        self.assertEqual(metrics["R2"], 1.0)
        self.assertEqual(metrics["Within_5_pct"], 100.0)

    def test_within_five_percent_boundary(self):
        y_true = [50.0, 50.0, 50.0, 60.0]
        y_pred = [55.0, 45.0, 55.1, 50.0]
        metrics = calculate_clinical_metrics(y_true, y_pred)
        self.assertEqual(metrics["Within_5_pct"], 50.0)
        self.assertAlmostEqual(metrics["MAE"], 6.28, places=2)

    def test_constant_targets_return_zero_correlation_and_r2(self):
        metrics = calculate_clinical_metrics([50.0, 50.0, 50.0], [48.0, 50.0, 52.0])
        self.assertEqual(metrics["Pearson_r"], 0.0)
        self.assertEqual(metrics["R2"], 0.0)

    def test_invalid_inputs_raise_value_error(self):
        with self.assertRaises(ValueError):
            calculate_clinical_metrics([], [])
        with self.assertRaises(ValueError):
            calculate_clinical_metrics([50.0, 60.0], [50.0])


if __name__ == "__main__":
    unittest.main()
