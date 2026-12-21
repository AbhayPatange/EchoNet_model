# EchoCard-AI System Architecture

## Overview
EchoCard-AI is an end-to-end clinical PACS diagnostic platform engineered for automated, spatiotemporal assessment of Left Ventricular Ejection Fraction (LVEF) from 2D echocardiography video sequences.

```
+-------------------------------------------------------------------------+
|                        CLINICAL PACS WORKSTATION                        |
|      (React 18 + Tailwind CSS + Three.js 3D Heart + Vite on :3000)      |
+-------------------------------------------------------------------------+
                                    |
                            HTTP / REST API
                 (GET/POST /api/preview, POST /api/predict)
                                    v
+-------------------------------------------------------------------------+
|                         FASTAPI INFERENCE ENGINE                        |
|       (Staging Validation: 50 MB Max, Format Check, Frame Decode)       |
+-------------------------------------------------------------------------+
         |                                                 |
         v                                                 v
+----------------------------------+     +--------------------------------+
|      SPATIOTEMPORAL STREAM       |     |       ANATOMICAL STREAM        |
|  (3D ResNet-18 Kinetics Model)   |     |    (nnU-Net v2 Segmentation)   |
+----------------------------------+     +--------------------------------+
| • 32 Sequential Beating Frames   |     | • End-Diastole (ED) Phase Frame|
| • Tracks Myocardial Strain Rate  |     | • End-Systole (ES) Phase Frame |
| • Wall Contraction Velocity      |     | • Biplane Simpson's Disk Rule  |
| • 3D Grad-CAM Explainability     |     | • Cavity Dice: 92.56%          |
| • MAE: 4.18% across 10,030 scans |     | • MAE: 7.8% Geometric Baseline |
+----------------------------------+     +--------------------------------+
         \                                                 /
          \                                               /
           v                                             v
+-------------------------------------------------------------------------+
|                    NEURO-SYMBOLIC HYBRID ENSEMBLE                       |
|           LVEF_final = 0.70 * EF_Anatomical + 0.30 * EF_Kinetics         |
|         • Eliminates Single-Plane Foreshortening Acoustic Artifacts     |
|         • Automated Discrepancy Guardrail (>12% Divergence Flagged)    |
+-------------------------------------------------------------------------+
                                    |
                                    v
+-------------------------------------------------------------------------+
|                    TRIAGE TELEMETRY & VECTOR RETRIEVAL                  |
|    • AHA/ASE Stratification (Normal / Mild / Severe HFrEF)              |
|    • Continuous Cardiac Cycle Volume Curve (EDV, ESV, Stroke Volume)    |
|    • FAISS Vector Similarity: Top-3 Historical Case Retrieval           |
|    • Automated Clinical PDF Report Generation (Doctor + Patient Plain)  |
+-------------------------------------------------------------------------+
```

## Data Transformation Pipeline
1. **Raw Video Input:** Ultrasound stream in DICOM, MP4, AVI, MOV, MKV, or WebM format (or still images for previewing).
2. **Upload Staging & Preview:** `POST /api/preview` validates extension, enforces the 50 MB limit, stages into a temporary directory under `backend/uploads/`, and checks whether the clip contains at least 32 source frames.
3. **Temporal Resampling:** Uniform temporal sampling (`np.linspace`) selects 32 frames across the input clip.
4. **Spatial Normalization:** Crops sector boundaries, normalizes pixel intensity, and resizes to `(3, 32, 112, 112)`.
5. **Parallel Inference:**
   - 3D-CNN analyzes multi-frame optical flow and wall thickening rate.
   - nnU-Net isolates the left ventricular blood pool at peak expansion and peak contraction.
6. **Hemodynamic Telemetry:** Integrates disk diameters along the ventricular long axis to compute physical stroke volume and LVEF.
