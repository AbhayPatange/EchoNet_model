#!/usr/bin/env python3
"""
EchoCard-AI Temporal Video Preprocessor
Performs uniform temporal frame sampling and spatial resizing for 3D-CNN ingestion.
"""
import cv2
import numpy as np


def sample_video_frames(video_path, target_frames=32, target_size=(112, 112)):
    """
    Extracts, normalizes, and uniformly resamples video frames into
    a float32 array of shape (target_frames, height, width, 3) in [0, 1].
    """
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        cap.release()
        raise RuntimeError(f"Unable to open video: {video_path}")

    frames = []
    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            resized = cv2.resize(frame, target_size, interpolation=cv2.INTER_AREA)
            rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB)
            frames.append(rgb)
    finally:
        cap.release()

    if not frames:
        raise ValueError(f"Unable to read frames from video: {video_path}")

    total_frames = len(frames)
    # Uniform temporal indexing
    indices = np.linspace(0, total_frames - 1, target_frames, dtype=int)
    sampled = [frames[i] for i in indices]

    # Convert to numpy array normalized [0, 1]
    tensor_arr = np.array(sampled, dtype=np.float32) / 255.0
    return tensor_arr


if __name__ == "__main__":
    print("=== EchoCard-AI Video Preprocessing Utility Ready ===")
    print("Standard Input: 32 frames @ 112x112 spatial resolution.")
