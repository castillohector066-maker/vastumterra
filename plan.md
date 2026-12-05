# Fase 2A — Prueba de Concepto de Detección de Residuos con YOLO11n + ONNX + Dataset TACO

## Contexto del Proyecto

Este proyecto ya cuenta con una Fase 1 completada:

- React + TypeScript + Vite
- Arquitectura modular
- Backend Hono
- Turso
- Supabase Auth
- Supabase Storage
- MapLibre
- Sistema de playas
- Sistema de reportes
- Validación GPS EXIF

Sin embargo, antes de continuar con la integración completa en la aplicación principal, se realizará una Prueba de Concepto (PoC) enfocada exclusivamente en la detección de residuos mediante Inteligencia Artificial.

El objetivo es validar que el pipeline de visión artificial funciona correctamente antes de invertir tiempo en integración móvil, sincronización offline o dashboards avanzados.

---

# Objetivo General

Validar que un modelo YOLO ejecutado mediante ONNX Runtime es capaz de detectar residuos presentes en fotografías de playas y visualizar los resultados mediante bounding boxes.

Esta fase NO debe conectarse al sistema principal.

Debe desarrollarse como un proyecto independiente y aislado.

---

# Objetivo de la Fase 2A

Construir una aplicación experimental simple donde:

1. El usuario selecciona una imagen.
2. La imagen es procesada localmente.
3. El modelo ONNX ejecuta inferencia.
4. Se detectan residuos.
5. Se dibujan bounding boxes.
6. Se muestran etiquetas y nivel de confianza.
7. Se visualizan estadísticas básicas.

---

# Tecnologías Obligatorias

## Frontend

- React
- TypeScript
- Vite

## IA

- YOLO11n
- ONNX Runtime Web

## Dataset

- TACO Dataset

Referencia:

https://github.com/pedropro/TACO

---

# Restricción Importante

NO utilizar backend.

Todo debe ejecutarse localmente en el navegador.

Objetivo:

Validar únicamente:

- modelo
- inferencia
- rendimiento
- detección

---

# Flujo de Usuario

Usuario:

Selecciona una imagen

↓

Vista previa

↓

Botón Analizar

↓

Carga modelo ONNX

↓

Ejecuta inferencia

↓

Dibuja resultados

↓

Muestra estadísticas

---

# Interfaz Inicial

Mantener diseño extremadamente simple.

Pantalla única.

Componentes:

## Área de carga

Permitir:

- Drag & Drop
- Selección manual

Formatos:

- JPG
- JPEG
- PNG

---

## Vista previa

Mostrar imagen original.

---

## Botón Analizar

Ejecutar inferencia.

---

## Canvas de Resultados

Dibujar:

- Bounding Boxes
- Etiquetas
- Nivel de confianza

Encima de la imagen.

---

## Panel de Resultados

Mostrar:

Total de objetos detectados

Ejemplo:

- Plastic
- Bottle
- Can
- Paper

Cantidad detectada por categoría.

---

# Modelo de IA

Utilizar:

YOLO11n

Exportado a:

ONNX

---

# Dataset

Dataset principal:

TACO

Repositorio:

https://github.com/pedropro/TACO

---

# Arquitectura de Código

Crear estructura preparada para futuras fases.

src/

components/

- ImageUploader
- ImagePreview
- DetectionCanvas
- ResultsPanel

features/

- detection

services/

- onnxService
- imageProcessingService

types/

- Detection
- BoundingBox
- ModelResult

utils/

- drawBoundingBoxes
- imageResize

assets/

- models

---

# Servicio de Inferencia

Crear una capa independiente.

Ejemplo:

onnxService

Responsabilidades:

- cargar modelo
- preparar imagen
- ejecutar inferencia
- retornar resultados normalizados

No mezclar lógica de IA con componentes React.

---

# Preprocesamiento

Preparar la imagen antes de la inferencia.

Ejemplos:

- resize
- normalization
- tensor conversion

Todo debe estar encapsulado.

---

# Postprocesamiento

Implementar:

- confidence threshold
- non maximum suppression (NMS)

Configurable.

Valores iniciales:

Confidence Threshold:

0.25

NMS Threshold:

0.45

---

# Resultados Esperados

Cada detección debe contener:

```ts
{
  className: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
```

---

# Métricas Básicas

Mostrar:

Número total de detecciones

Ejemplo:

```text
Plastic Bottle: 5

Plastic Bag: 3

Can: 2

Paper: 4

Total: 14
```

---

# Rendimiento

Registrar:

Tiempo de inferencia.

Ejemplo:

```text
Inference Time:

132 ms
```

---

# Manejo de Errores

Si:

- modelo no carga
- imagen inválida
- inferencia falla

Mostrar mensajes claros.

---

# Entregables de la Fase 2A

La fase se considera completada cuando:

✅ El usuario puede cargar una imagen.

✅ La imagen se visualiza correctamente.

✅ El modelo ONNX carga correctamente.

✅ La inferencia se ejecuta.

✅ Se muestran bounding boxes.

✅ Se muestran etiquetas.

✅ Se muestran niveles de confianza.

✅ Se muestran estadísticas básicas.

✅ Se registra tiempo de inferencia.

---

# Fase 2B — Aplicación Móvil

NO IMPLEMENTAR TODAVÍA.

Una vez completada la Fase 2A:

Migrar la funcionalidad hacia:

- Tauri Mobile

Objetivos:

- cámara nativa
- procesamiento local
- GPS
- funcionamiento offline

Flujo esperado:

Tomar Foto

↓

Procesar con ONNX localmente

↓

Mostrar detecciones

↓

Guardar resultado localmente

---

# Fase 2C — Integración con el Sistema Principal

NO IMPLEMENTAR TODAVÍA.

Una vez completada la Fase 2B:

Integrar la detección dentro del proyecto principal.

Objetivos:

- Reportes con IA
- Conteo automático de residuos
- Evidencia antes/después
- Estadísticas

---

# Fase 3 — Comparación Antes y Después

NO IMPLEMENTAR TODAVÍA.

Objetivos:

Foto Antes

↓

Detección IA

↓

Foto Después

↓

Detección IA

↓

Comparación automática

Ejemplo:

Antes:

48 residuos detectados

Después:

7 residuos detectados

Reducción:

85%

---

# Fase 4 — Dashboard Inteligente

NO IMPLEMENTAR TODAVÍA.

Objetivos:

- estadísticas globales
- residuos por playa
- tendencias
- histórico
- mapas de calor
- zonas críticas

---

# Fase 5 — Integración con Drones

NO IMPLEMENTAR TODAVÍA.

Objetivos:

- captura aérea
- procesamiento masivo
- rutas de vuelo
- generación automática de reportes

---

# Restricción Final

La prioridad absoluta de esta fase es validar el pipeline:

Imagen

↓

YOLO11n

↓

ONNX Runtime

↓

Bounding Boxes

↓

Resultados

No agregar autenticación.

No agregar base de datos.

No agregar backend.

No agregar dashboard.

No agregar GPS.

No agregar funcionalidades fuera del alcance de la prueba de concepto.