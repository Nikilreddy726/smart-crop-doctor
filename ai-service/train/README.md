# Smart Crop Doctor — ML Training & Validation Guide

## Current Status (Honest Summary)
| Component | Status |
|---|---|
| Verified Scientific RAG Knowledge Base (`server/data/knowledge_base.json`) | **Implemented** (ICAR, TNAU, CABI, EPPO, RHS, FAO links) |
| Hybrid Evidence-Based Pipeline (`server/index.js` + `server/knowledgeBaseSearch.js`) | **Implemented** (Crop-first, RAG lookup, strict chemical withholding, honest uncertainty) |
| EfficientNet-B0 Classifier (`ai-service/models/efficientnet_crop_disease.pt` & `.onnx`) | **Trained & Integrated** (`PlantVillage + PlantDoc`: **97.29% Acc**, **0.9680 F1**, **0.0140 ECE**, 15 classes, ONNX Runtime) |
| U-Net / YOLOv8-Seg Weights (`ai-service/models/leaf_lesion_seg.pt`) | **Pending training** (training script provided) |
| Segmentation status | App honestly displays **"Measurement unavailable"** until pixel-level lesion segmentation weights are trained. |

## Datasets & Licensing
- **PlantVillage** (CC0 / public research) — clean lab-background leaves; **must** be supplemented with real field photos before claiming field accuracy.
- **PlantDoc** (CC BY 4.0) — real-world field images for realistic generalization testing.
- **PlantSeg** — pixel-level lesion segmentation masks for genuine IoU / affected-area calculation.
- Always check the exact license of each dataset before commercial redistribution.

## Train EfficientNet Classifier (Calibrated)
```bash
pip install torch torchvision timm scikit-learn pillow numpy
python ai-service/train/train_efficientnet.py --data-dir /path/to/dataset --model efficientnet_b0 --epochs 15
```
Outputs placed in `ai-service/models/`:
- `efficientnet_crop_disease.pt`
- `classes.json`
- `calibration.json` (temperature + independent test Accuracy, Precision, Recall, F1, ECE, duplicate count)

## Train Lesion Segmentation (YOLOv8-Seg)
```bash
pip install ultralytics opencv-python
python ai-service/train/train_segmentation.py --data-yaml /path/to/plantseg.yaml --epochs 40
```
Copy `best.pt` to `ai-service/models/leaf_lesion_seg.pt`.

## Validation Rules
- Always keep train, val, and test splits strictly **deduplicated** (`check_split_duplicates` runs automatically).
- Test against **unknown crops**, **unknown diseases**, **blurry photos**, and **non-plant images**.
- Never report training accuracy as real-world accuracy.
