# VastumTerra

Aplicacion movil para la deteccion de residuos en playas mediante inteligencia artificial.
Corre el modelo YOLO11n (exportado a ONNX) directamente en el dispositivo, sin conexion a servidores.

## Estado actual

- **Fase 2A** — PoC web de deteccion con ONNX (`apps/poc-detection`) ✅
- **Fase 2B** — App movil Android con Tauri + ONNX Runtime (`apps/mobile`) ✅ (en desarrollo)

---

## Requisitos previos

### Node / pnpm

- [Node.js 18+](https://nodejs.org)
- [pnpm 8+](https://pnpm.io/installation)

```bash
npm install -g pnpm
```

### Rust (para Tauri)

```bash
# Windows — instalar desde https://rustup.rs
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

### Android SDK (para compilar la app Android)

1. Instalar [Android Studio](https://developer.android.com/studio)
2. Desde Android Studio → SDK Manager instalar:
   - Android SDK Platform 34
   - Android SDK Build-Tools 34
   - NDK (Side by side) — version 27+
3. Configurar variables de entorno:

```powershell
# PowerShell (agregar al perfil)
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NDK_HOME = "$env:ANDROID_HOME\ndk\<version>"
```

---

## Instalacion

```bash
# 1. Clonar el repositorio
git clone https://github.com/Snowclik/VastumTerra.git
cd VastumTerra

# 2. Instalar dependencias Node
pnpm install
```

---

## App movil (apps/mobile)

### Copiar archivos WASM de ONNX Runtime

Este paso descarga los binarios WASM necesarios para ejecutar el modelo en el navegador/WebView:

```bash
pnpm --filter mobile run setup:wasm
```

### Desarrollo web (navegador)

```bash
pnpm --filter mobile run dev
# Abrir http://localhost:1420
```

### Desarrollo Android (dispositivo/emulador conectado)

```bash
pnpm --filter mobile run android:dev
```

Requiere dispositivo Android conectado con depuracion USB activada, o emulador corriendo.

### Build Android (APK/AAB)

```bash
pnpm --filter mobile run android:build
```

El APK queda en `apps/mobile/src-tauri/gen/android/app/build/outputs/`.

---

## PoC de deteccion web (apps/poc-detection)

Version web de prueba del pipeline ONNX. Util para validar el modelo sin necesidad de Android.

```bash
# Copiar WASM
pnpm --filter poc-detection run setup:wasm

# Iniciar dev server
pnpm --filter poc-detection run dev
# Abrir http://localhost:5173
```

---

## Modelo ONNX (TACO)

El modelo entrenado (`yolo11n-taco.onnx`) detecta residuos en 60 categorias del dataset TACO.

### Si el modelo ya esta en el repo

Los modelos estan en:
- `apps/mobile/public/models/yolo11n-taco.onnx`
- `apps/poc-detection/public/models/yolo11n-taco.onnx`

No hace falta hacer nada mas.

### Si necesitas reentrenar el modelo

**Requisitos Python:**
- Python 3.10+
- GPU NVIDIA con CUDA (recomendado) o CPU

```bash
pip install roboflow ultralytics

python train_taco.py
```

El script descarga el dataset TACO (~180 MB), entrena YOLO11n por 50 epochs y exporta el modelo a ONNX automaticamente.

| Archivo | Ruta |
|---|---|
| Pesos PyTorch | `runs/taco/yolo11n-taco/weights/best.pt` |
| Modelo ONNX final | `apps/poc-detection/public/models/yolo11n-taco.onnx` |

Luego copia el modelo al mobile:

```bash
copy apps\poc-detection\public\models\yolo11n-taco.onnx apps\mobile\public\models\yolo11n-taco.onnx
```

---

## Estructura del proyecto

```
VastumTerra/
├── apps/
│   ├── mobile/          # App Android con Tauri + ONNX
│   └── poc-detection/   # PoC web (solo navegador)
├── packages/
│   └── shared/          # Tipos compartidos
├── train_taco.py        # Script de entrenamiento
└── TRAINING.md          # Guia de entrenamiento detallada
```
