"""
Entrena YOLO11n en el dataset TACO y exporta el modelo a ONNX.

Requisitos:
    pip install roboflow ultralytics

Uso:
    python train_taco.py

El modelo exportado se copia automáticamente a:
    apps/poc-detection/public/models/yolo11n-taco.onnx
"""
import os
import shutil
import pathlib
from roboflow import Roboflow
from ultralytics import YOLO

# ── Descarga dataset ──────────────────────────────────────────────────────────
print("Descargando dataset TACO desde Roboflow...")
# La clave de Roboflow se lee de una variable de entorno; no se guarda en el código
rf = Roboflow(api_key=os.environ["ROBOFLOW_API_KEY"])
project = rf.workspace("snowcliks-workspace").project("taco-dataset-ql1ng-jpemf")
version = project.version(1)
dataset = version.download("yolov11")
print(f"Dataset en: {dataset.location}")

# Roboflow a veces genera una carpeta anidada con el mismo nombre.
# Buscamos el data.yaml cuyas rutas relativas existen realmente.
data_yaml = pathlib.Path(dataset.location) / "data.yaml"
nested_yaml = pathlib.Path(dataset.location) / pathlib.Path(dataset.location).name / "data.yaml"
if nested_yaml.exists() and (nested_yaml.parent / "train" / "images").exists():
    data_yaml = nested_yaml
print(f"Usando data.yaml: {data_yaml}")

# ── Entrenamiento ─────────────────────────────────────────────────────────────
print("\nIniciando entrenamiento (detecta GPU automáticamente)...")
model = YOLO("yolo11n.pt")
model.train(
    data=str(data_yaml),
    epochs=50,
    imgsz=640,
    batch=16,
    workers=4,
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
print("  Haz git add + git commit + git push para compartirlo.")
