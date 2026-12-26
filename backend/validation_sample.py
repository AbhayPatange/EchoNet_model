"""Rebuild the research page's deterministic, de-identified test sample."""
import json
import numpy as np
import pandas as pd
import torch

from inference import DEVICE, FILELIST_PATH, get_model, load_media_frames


def sample():
    studies = pd.read_csv(FILELIST_PATH)
    studies = studies[studies.Split == "TEST"].sample(frac=1, random_state=42)
    model, _ = get_model()
    pairs = []
    with torch.no_grad():
        for study in studies.itertuples():
            path = FILELIST_PATH.parent / "Videos" / (study.FileName + ".avi")
            if not path.is_file() or pd.isna(study.EF):
                continue
            try:
                frames, _, _ = load_media_frames(str(path))
            except RuntimeError:
                continue
            rgb = torch.tensor(np.array(frames)[:, :, :, ::-1].copy()).float()
            tensor = rgb.permute(3, 0, 1, 2).unsqueeze(0).to(DEVICE) / 255
            pairs.append([round(study.EF, 2), round(model(tensor).item() * 100, 2)])
            if len(pairs) == 128:
                return pairs
    raise RuntimeError("Fewer than 128 readable test studies")


if __name__ == "__main__":
    from pathlib import Path

    out = Path(__file__).resolve().parents[1] / "frontend/public/reports/test-subset.json"
    out.write_text(json.dumps(sample(), allow_nan=False), encoding="utf-8")
