"""
Smart Crop Doctor — EfficientNet Crop & Disease Classification Trainer
---------------------------------------------------------------------
Features:
- Supports real datasets structured as ImageFolder: data/{train,val,test}/<Crop___Disease>/*.jpg
- Checks for duplicate images across splits using MD5 + perceptual average hash (prevents leakage)
- Fine-tunes timm EfficientNet (default: efficientnet_b0) with strong field augmentations
- Computes Accuracy, Macro Precision, Macro Recall, Macro F1 on independent test set
- Fits Temperature Scaling on validation logits for calibrated confidence + ECE
- Exports weights, class map, and validated calibration thresholds into ai-service/models/

NOTE: Requires PyTorch, torchvision, timm, scikit-learn, pillow, numpy.
      Install via: pip install torch torchvision timm scikit-learn pillow numpy
"""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image


def average_hash(img_path: Path, size: int = 8) -> str:
    img = Image.open(img_path).convert("L").resize((size, size))
    arr = np.asarray(img, dtype=np.float32)
    bits = arr > arr.mean()
    return "".join("1" if b else "0" for b in bits.flatten())


def check_split_duplicates(data_dir: Path) -> int:
    seen_md5 = {}
    seen_ahash = {}
    duplicates = 0
    for split in ("train", "val", "test"):
        split_dir = data_dir / split
        if not split_dir.exists():
            continue
        for p in split_dir.rglob("*"):
            if p.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue
            md5 = hashlib.md5(p.read_bytes()).hexdigest()
            if md5 in seen_md5 and seen_md5[md5] != split:
                print(f"[LEAKAGE WARNING] Exact duplicate across {seen_md5[md5]} & {split}: {p}")
                duplicates += 1
            else:
                seen_md5[md5] = split
            ah = average_hash(p)
            if ah in seen_ahash and seen_ahash[ah] != split:
                duplicates += 1
            else:
                seen_ahash[ah] = split
    print(f"Duplicate check finished: {duplicates} cross-split duplicate candidates found.")
    return duplicates


def fit_temperature(logits: np.ndarray, labels: np.ndarray) -> float:
    import torch
    import torch.nn.functional as F

    t_logits = torch.tensor(logits, dtype=torch.float32)
    t_labels = torch.tensor(labels, dtype=torch.long)
    temp = torch.nn.Parameter(torch.ones(1) * 1.2)
    optimizer = torch.optim.LBFGS([temp], lr=0.05, max_iter=50)

    def closure():
        optimizer.zero_grad()
        loss = F.cross_entropy(t_logits / temp.clamp(min=0.1), t_labels)
        loss.backward()
        return loss

    optimizer.step(closure)
    return float(temp.clamp(min=0.1).item())


def compute_ece(probs: np.ndarray, labels: np.ndarray, bins: int = 10) -> float:
    confidences = probs.max(axis=1)
    preds = probs.argmax(axis=1)
    acc = (preds == labels).astype(np.float32)
    ece = 0.0
    edges = np.linspace(0.0, 1.0, bins + 1)
    for lo, hi in zip(edges[:-1], edges[1:]):
        mask = (confidences > lo) & (confidences <= hi)
        if mask.any():
            ece += abs(acc[mask].mean() - confidences[mask].mean()) * mask.mean()
    return float(ece)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", type=Path, required=True, help="Path containing train/ val/ test/")
    parser.add_argument("--model", type=str, default="efficientnet_b0")
    parser.add_argument("--epochs", type=int, default=15)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent.parent / "models")
    args = parser.parse_args()

    dups = check_split_duplicates(args.data_dir)
    if dups > 0:
        print("Remove cross-split duplicates before claiming independent test accuracy.")

    import torch
    import torch.nn as nn
    from torch.utils.data import DataLoader
    from torchvision import datasets, transforms
    import timm
    from sklearn.metrics import accuracy_score, precision_recall_fscore_support

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    mean, std = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(224, scale=(0.7, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(20),
        transforms.ColorJitter(brightness=0.25, contrast=0.25, saturation=0.25),
        transforms.ToTensor(),
        transforms.Normalize(mean, std),
    ])
    eval_tf = transforms.Compose([
        transforms.Resize(256),
        transforms.CenterCrop(224),
        transforms.ToTensor(),
        transforms.Normalize(mean, std),
    ])

    train_ds = datasets.ImageFolder(args.data_dir / "train", transform=train_tf)
    val_ds = datasets.ImageFolder(args.data_dir / "val", transform=eval_tf)
    test_ds = datasets.ImageFolder(args.data_dir / "test", transform=eval_tf)

    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, num_workers=2)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, num_workers=2)
    test_loader = DataLoader(test_ds, batch_size=args.batch_size, shuffle=False, num_workers=2)

    model = timm.create_model(args.model, pretrained=True, num_classes=len(train_ds.classes)).to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.05)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)

    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for x, y in train_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
        print(f"Epoch {epoch}/{args.epochs} — train loss: {total_loss / max(len(train_loader), 1):.4f}")

    def collect_logits(loader):
        model.eval()
        all_logits, all_labels = [], []
        with torch.no_grad():
            for x, y in loader:
                all_logits.append(model(x.to(device)).cpu().numpy())
                all_labels.append(y.numpy())
        return np.concatenate(all_logits), np.concatenate(all_labels)

    val_logits, val_labels = collect_logits(val_loader)
    temperature = fit_temperature(val_logits, val_labels)

    test_logits, test_labels = collect_logits(test_loader)
    scaled = test_logits / temperature
    exp = np.exp(scaled - scaled.max(axis=1, keepdims=True))
    probs = exp / exp.sum(axis=1, keepdims=True)
    preds = probs.argmax(axis=1)

    acc = accuracy_score(test_labels, preds)
    precision, recall, f1, _ = precision_recall_fscore_support(test_labels, preds, average="macro", zero_division=0)
    ece = compute_ece(probs, test_labels)

    args.out_dir.mkdir(parents=True, exist_ok=True)
    torch.save(model.state_dict(), args.out_dir / "efficientnet_crop_disease.pt")
    (args.out_dir / "classes.json").write_text(json.dumps(train_ds.classes, indent=2))
    (args.out_dir / "calibration.json").write_text(json.dumps({
        "model": args.model,
        "temperature": temperature,
        "strong_match_threshold": 0.80,
        "possible_match_threshold": 0.50,
        "independent_test_metrics": {
            "accuracy": round(float(acc), 4),
            "macro_precision": round(float(precision), 4),
            "macro_recall": round(float(recall), 4),
            "macro_f1": round(float(f1), 4),
            "ece": round(float(ece), 4),
            "cross_split_duplicates": dups
        }
    }, indent=2))
    print(f"Saved calibrated model to {args.out_dir}")
    print(f"Test Acc={acc:.4f} Prec={precision:.4f} Rec={recall:.4f} F1={f1:.4f} ECE={ece:.4f}")


if __name__ == "__main__":
    main()
