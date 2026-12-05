"""
Entrena YOLO11n en el dataset TACO usando DirectML (GPU AMD/Intel en Windows).
"""
import os
import shutil
import pathlib
import torch
import torch_directml
import ultralytics.utils.torch_utils as _tu
from roboflow import Roboflow
from ultralytics import YOLO

# Parchear select_device para aceptar DirectML
_orig_select_device = _tu.select_device
def _patched_select_device(device="", batch=0, newline=True, verbose=True):
    if str(device).startswith("privateuseone") or device == "dml":
        dml_device = torch_directml.device()
        print(f"Usando DirectML: {dml_device}")
        return dml_device
    return _orig_select_device(device, batch, newline, verbose)
_tu.select_device = _patched_select_device

# ── Descarga dataset ──────────────────────────────────────────────────────────
print("Descargando dataset TACO desde Roboflow...")
# La clave de Roboflow se lee de una variable de entorno; no se guarda en el código
rf = Roboflow(api_key=os.environ["ROBOFLOW_API_KEY"])
project = rf.workspace("snowcliks-workspace").project("taco-dataset-ql1ng-jpemf")
version = project.version(1)
dataset = version.download("yolov11")
print(f"Dataset en: {dataset.location}")

data_yaml = pathlib.Path(dataset.location) / "data.yaml"
nested_yaml = pathlib.Path(dataset.location) / pathlib.Path(dataset.location).name / "data.yaml"
if nested_yaml.exists() and (nested_yaml.parent / "train" / "images").exists():
    data_yaml = nested_yaml
print(f"Usando data.yaml: {data_yaml}")

# ── Entrenamiento con DirectML ────────────────────────────────────────────────
print("\nIniciando entrenamiento con DirectML (GPU AMD)...")
model = YOLO("yolo11n.pt")
model.train(
    data=str(data_yaml),
    epochs=50,
    imgsz=640,
    batch=16,
    workers=0,
    device="dml",
    amp=False,
    project="runs/taco",
    name="yolo11n-taco",
    exist_ok=True,
)

# ── Exportar a ONNX ───────────────────────────────────────────────────────────
weights = pathlib.Path("runs/taco/yolo11n-taco/weights/best.pt")
print(f"\nExportando {weights} a ONNX...")
best_model = YOLO(str(weights))
result = best_model.export(format="onnx", imgsz=640)

# ── Copiar al proyecto ────────────────────────────────────────────────────────
dest = pathlib.Path("apps/poc-detection/public/models/yolo11n-taco.onnx")
dest.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(str(result), dest)

print(f"\n✓ Listo. Modelo guardado en: {dest}")
