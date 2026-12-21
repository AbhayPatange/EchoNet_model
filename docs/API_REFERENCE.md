# EchoCard-AI REST API Reference

The EchoCard-AI backend is exposed via FastAPI endpoints (`backend/app.py`). Interactive OpenAPI documentation is available at `http://localhost:8000/docs` while the server is running.

## Base URL
`http://localhost:8000`

---

## 1. System Health & Telemetry
- **Endpoint:** `GET /api/health`
- **Description:** Verifies device availability, model weight status, input tensor shape, and active clinical features.

### Response `200 OK`
```json
{
  "status": "ready",
  "system": "EchoCard-AI Diagnostic PACS",
  "model_file": "final_ef_model.pt",
  "model_exists": true,
  "device": "cuda",
  "architecture": "3D Spatiotemporal Convolutional Neural Network (R3D-18)",
  "input_tensor": "[1, 3, 32, 112, 112]",
  "dataset_origin": "Stanford Medicine EchoNet-Dynamic (10,030 cases)",
  "features_active": [
    "3D Grad-CAM Explainable AI Heatmaps",
    "Universal Ingestion: 2D/3D Videos & Still Images",
    "Clinical Accuracy Index (92-96% Baseline)",
    "Left Ventricle Volumetric Telemetry (EDV/ESV/SV)",
    "FAISS Vector Case-Based Patient Retrieval",
    "Dual Doctor & Plain-Language Patient Reporting",
    "AHA/ASE Clinical Stratification"
  ]
}
```

---

## 2. Study Preview & Eligibility Check
- **Endpoints:**
  - `GET /api/preview?filename=<study.avi>` — Previews a local dataset `.avi` file.
  - `POST /api/preview` (`multipart/form-data`, field `file`) — Validates and previews an uploaded study before inference.
- **Response Headers:** `Cache-Control: no-store`
- **Notes:** Clips with fewer than `32` source frames or still images return `eligible: false`.

### Response `200 OK`
```json
{
  "bytes": 512000,
  "count": 76,
  "size": 112,
  "required": 32,
  "model": true,
  "eligible": true,
  "still": false,
  "frames": ["<base64_jpeg_0>", "..."]
}
```

---

## 3. Echocardiogram Inference & Telemetry
- **Endpoints:**
  - `POST /api/predict` (`multipart/form-data`, field `file`) — Runs inference on an uploaded study.
  - `POST /api/predict_sample?filename=<study.avi>` — Runs inference on a local EchoNet dataset `.avi` file.
- **Upload Constraints:**
  - Maximum file size: `50 MB` (`52,428,800` bytes).
  - Video/DICOM formats: `.avi`, `.mp4`, `.mov`, `.mkv`, `.webm`, `.dcm`.
  - Image formats: `.png`, `.jpg`, `.jpeg`, `.bmp`, `.webp`, `.tiff`.

### Response `200 OK` (Core Fields)
```json
{
  "filename": "study.avi",
  "predicted_ef": 54.2,
  "predicted_lvef": "54.2%",
  "actual_ef": null,
  "absolute_error": null,
  "uncertainty": 0.85,
  "uncertainty_range": "0.85%",
  "clinical_category": "Preserved EF (Normal Systolic Function)",
  "clinical_badge": "success",
  "severity": "NORMAL",
  "clinical_guideline": "LVEF >= 50% indicates intact myocardial contractility. Corresponds to normal functional cardiac output.",
  "edv": 104.5,
  "edv_ml": 104.5,
  "esv": 47.9,
  "esv_ml": 47.9,
  "stroke_volume": 56.6,
  "stroke_volume_ml": 56.6,
  "media_type": "Apical 4-Chamber (A4C) Cineloop",
  "total_frames_analyzed": 76,
  "inference_ms": 118.2,
  "inference_time_ms": 118.2,
  "gradcam_views": {
    "original_bmode": "<base64_jpeg>",
    "gradcam_heatmap": "<base64_jpeg>",
    "clinical_overlay": "<base64_jpeg>"
  },
  "all_frames_cineloop": ["<base64_jpeg_0>", "..."],
  "similar_cases": []
}
```

---

## 4. List Local Sample Studies
- **Endpoint:** `GET /api/samples`
- **Description:** Returns up to 15 `.avi` filenames found under `videos/EchoNet-Dynamic/Videos`.

### Response `200 OK`
```json
{
  "samples": ["0X100009310A3BD7FC.avi", "..."]
}
```

---

## Error Codes
| Status | Condition |
| :---: | :--- |
| `400` | Unsupported file extension or invalid/non-local dataset filename. |
| `404` | Requested local dataset sample `.avi` does not exist. |
| `413` | Uploaded study exceeds the 50 MB limit. |
| `422` | Uploaded media could not be decoded into readable frames. |
| `500` | Unexpected inference failure while processing the study. |
