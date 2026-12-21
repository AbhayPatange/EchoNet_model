from pathlib import Path
import sys
import tempfile
import unittest

import cv2
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from scripts.preprocess_videos import sample_video_frames


class PreprocessVideosTests(unittest.TestCase):
    def test_missing_video_raises_runtime_error(self):
        with tempfile.TemporaryDirectory() as folder:
            missing = Path(folder) / "does_not_exist.avi"
            with self.assertRaises(RuntimeError):
                sample_video_frames(missing)

    def test_sample_video_frames_returns_normalized_tensor(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "sample.avi"
            writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 30, (80, 60))
            self.assertTrue(writer.isOpened())
            try:
                for i in range(12):
                    writer.write(np.full((60, 80, 3), i * 10, dtype=np.uint8))
            finally:
                writer.release()

            arr = sample_video_frames(path, target_frames=32, target_size=(112, 112))
            self.assertEqual(arr.shape, (32, 112, 112, 3))
            self.assertEqual(arr.dtype, np.float32)
            self.assertGreaterEqual(float(arr.min()), 0.0)
            self.assertLessEqual(float(arr.max()), 1.0)


if __name__ == "__main__":
    unittest.main()
