"""Technical readiness checks for the study workspace. Run from backend/."""
import io
import json
from pathlib import Path
import tempfile
import unittest

import cv2
import numpy as np
from fastapi import HTTPException, UploadFile

from app import MAX_BYTES, preview, preview_upload, sample_path


class StudyPreviewTests(unittest.TestCase):
    def test_threshold_and_sampling(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "cine.avi"
            for count in (1, 31, 32, 76):
                with self.subTest(count=count):
                    writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"MJPG"), 30, (160, 120))
                    self.assertTrue(writer.isOpened())
                    for n in range(count):
                        writer.write(np.full((120, 160, 3), n * 3, dtype=np.uint8))
                    writer.release()
                    data = json.loads(preview(path).body)
                    self.assertEqual(data["eligible"], count >= 32)
                    self.assertEqual(data["count"], count)
                    self.assertEqual((data["width"], data["height"]), (160, 120))
                    self.assertEqual(len(data["frames"]), min(32, count))

    def test_still_is_not_a_cine(self):
        _, encoded = cv2.imencode(".png", np.zeros((112, 112, 3), dtype=np.uint8))
        response = preview_upload(UploadFile(io.BytesIO(encoded.tobytes()), filename="still.png"))
        data = json.loads(response.body)
        self.assertFalse(data["eligible"])
        self.assertEqual(len(data["frames"]), 1)
        self.assertEqual(response.headers["cache-control"], "no-store")

    def test_invalid_uploads(self):
        for name, size, status in (("empty.mp4", 0, 422), ("wrong.txt", 0, 400),
                                   ("large.avi", MAX_BYTES + 1, 413)):
            with self.assertRaises(HTTPException) as error:
                preview_upload(UploadFile(io.BytesIO(), filename=name, size=size))
            self.assertEqual(error.exception.status_code, status)

    def test_dataset_name_must_be_local(self):
        with self.assertRaises(HTTPException):
            sample_path("../other.avi")
