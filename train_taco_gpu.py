import shutil
import pathlib

if __name__ == '__main__':
    from roboflow import Roboflow
    from ultralytics import YOLO

    print("Dataset ya descargado, usando existente...")
    data_yaml = pathlib.Path("TACO-dataset-1/data.yaml")
    print(f"Usando: {data_yaml}")

    print("\nIniciando entrenamiento con RTX 3060...")
    model = YOLO("yolo11n.pt")
    model.train(
        data=str(data_yaml),
        epochs=50,
        imgsz=640,
        batch=16,
        workers=4,
        device=0,
        project="runs/taco",
        name="yolo11n-taco",
        exist_ok=True,
    )

    weights = pathlib.Path("runs/taco/yolo11n-taco/weights/best.pt")
    print(f"\nExportando {weights} a ONNX...")
    best = YOLO(str(weights))
    result = best.export(format="onnx", imgsz=640)

    dest = pathlib.Path("apps/poc-detection/public/models/yolo11n-taco.onnx")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(str(result), dest)
    print(f"\n✓ Listo. Modelo guardado en: {dest}")
