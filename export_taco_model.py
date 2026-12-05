"""
Exporta el mejor modelo TACO entrenado a ONNX y lo copia al proyecto.
Ejecutar después de que termine el entrenamiento.
"""
import shutil
import pathlib
from ultralytics import YOLO

WEIGHTS = pathlib.Path('runs/detect/runs/taco/yolo11n-taco/weights/best.pt')
DEST = pathlib.Path('apps/poc-detection/public/models/yolo11n-taco.onnx')

if not WEIGHTS.exists():
    print(f'ERROR: No se encontró {WEIGHTS}')
    print('Asegúrate de que el entrenamiento haya terminado.')
    exit(1)

print(f'Exportando {WEIGHTS} ...')
model = YOLO(str(WEIGHTS))
result = model.export(format='onnx', imgsz=640)

src = pathlib.Path(str(result))
DEST.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(src, DEST)
print(f'Modelo copiado a: {DEST}')
print('Listo. Recarga la app en http://localhost:5173')
