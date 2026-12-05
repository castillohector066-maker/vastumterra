# Entrenar el modelo TACO

Ejecutar esto desde la raíz del repositorio.

## Requisitos

- Python 3.10+
- GPU NVIDIA con CUDA (recomendado) o CPU
- pip

## Pasos

### 1. Instalar dependencias Python

```bash
pip install roboflow ultralytics
```

### 2. Ejecutar el script de entrenamiento

```bash
python train_taco.py
```

Este script hace todo automáticamente:
- Descarga el dataset TACO desde Roboflow (~180 MB)
- Entrena YOLO11n por 50 epochs (~10 min con GPU, ~4h con CPU)
- Exporta el modelo a ONNX
- Copia el resultado a la app

### 3. Dónde se guarda el modelo

| Archivo | Ruta |
|---|---|
| Pesos entrenados (PyTorch) | `runs/taco/yolo11n-taco/weights/best.pt` |
| **Modelo exportado (ONNX)** | `apps/poc-detection/public/models/yolo11n-taco.onnx` ← este es el importante |
| Dataset descargado | `TACO-dataset-1/` (ignorado por git) |

### 4. Subir el modelo al repositorio

```bash
git add apps/poc-detection/public/models/yolo11n-taco.onnx
git commit -m "Add trained TACO model"
git push
```

---

## Setup del frontend (para todos)

```bash
pnpm install
pnpm --filter poc-detection run setup:wasm
pnpm --filter poc-detection run dev
```

Abrir http://localhost:5173
