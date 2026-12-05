# CONTEXTO PARA CLAUDE CODE — VastumTerra

Lee este archivo completo antes de trabajar. Resume lo hecho en un chat anterior (Claude, 28 nov – 3 dic 2026).

## 1. Quiénes y para qué
- **Proyecto:** VastumTerra — detección y mapeo geolocalizado de desechos sólidos en playas. Sitio de estudio: **Playa Mata Oscura, Mariato, Veraguas, Panamá**.
- **Curso:** Ingeniería de Software II (Prof. Serafina González), UTP Centro Regional de Veraguas, grupo 4IL132.
- **Equipo:** Héctor Castillo, Miguel González, Gustavo Almanza.
- **Entrega final (Módulo 4):** el informe vale 50 % y la sustentación 50 %.
- Héctor escribe informal en español. Quiere resultados directos y documentos en español con tildes.

## 2. Cuál es el prototipo
- **El prototipo oficial es la app web `apps/poc-detection`** (React 18 + TypeScript + Vite) y está pensado **para computadora**.
- **`apps/mobile` (Tauri/Android) NO es parte del alcance actual.** No la uses ni la menciones como prototipo.
- La app tiene 3 pestañas:
  - **Imagen:** ImageUploader, DetectionCanvas y ResultsPanel.
  - **Video:** VideoAnalysis más `services/tracker.ts`.
  - **Mapeo:** `components/MapSection/MapSection.tsx`. Usa Leaflet con satélite Esri y OSM, lee el GPS EXIF con `exifr`, convierte HEIC con `heic2any`, pinta zonas rojas, calcula estadísticas e índice de urgencia y exporta GeoJSON.
- **Modelo:** `public/models/yolo11n-taco.onnx`, que es el mismo `best.onnx` del entrenamiento. Tiene 6 clases TACO (Cardboard, Glass, Metal, Other, Paper, Plastic) y entrada de 640. Umbrales: confianza 0,25 y NMS 0,45.
- La inferencia corre **en el navegador** con onnxruntime-web 1.26.0. Los archivos WASM se bajan del CDN de jsDelivr, así que hoy necesita internet.
- **Casos de uso implementados:** CU-02 Realizar monitoreo (incluye CU-03 Generar mapa) y CU-06 Visualizar mapa e identificar zonas críticas.

## 3. Cómo correrla
```powershell
cd apps/poc-detection
npx vite build      # NO usar "pnpm run build" (falla por D5)
npx vite preview    # http://localhost:4173
```
`pnpm run dev` (puerto 5173) funciona, pero en ese modo el mapa NO dibuja los marcadores (D1).

## 4. Defectos encontrados en las pruebas (pendientes de corregir en el código)
- **D1 — En `dev` no se ven los marcadores del mapa.** Está en `MapSection.tsx`, en el cleanup del efecto que crea el mapa (aprox. línea 182). React StrictMode monta el componente dos veces y `markerGroupRef` y `polygonLayerRef` quedan apuntando al primer mapa, que ya fue destruido.
  **Corrección:** en el cleanup, además de `mapRef.current = null`, poner `markerGroupRef.current = null` y `polygonLayerRef.current = null`.
- **D2 — El video sobrecuenta (61 detecciones para 4 residuos reales).** Está en `components/VideoAnalysis/index.tsx`, aprox. línea 161: suma +1 por cada track activo en cada cuadro.
  **Corrección:** contar IDs únicos de track (`Set<number>`) que estén confirmados (`hits` ≥ 2 o 3).
- **D3 — Al mapear un video salen duplicados (8 registros para 4).** MapSection extrae 6 cuadros y crea un WasteMarker por detección en cada cuadro.
  **Corrección:** usar el tracker o fusionar los puntos cercanos.
- **D4 — Los registros no se guardan.** Viven solo en el estado de React; al recargar vuelven los 5 `INITIAL_MARKERS` de ejemplo (línea 41), que además inflan la "confianza media".
  **Corrección:** quitar o marcar los datos de ejemplo y guardar en IndexedDB (o localStorage).
- **D5 — `pnpm run build` falla por tipos (tsc).** Está en `MapSection.tsx`, aprox. línea 388:
  `exifr.parse(file, { gps: true, tiff: true, ifd0: true, exif: true })` → `ifd0: true` no coincide con el tipo esperado.
  **Corrección:** usar `ifd0: {}` o tipar las opciones como `Options` de exifr.

Hallazgos de revisión (mejoras, no bloqueantes):
- **D6 — Georreferencia aproximada:** a cada residuo se le da la coordenada de la foto ± 0,00015° aleatorio, en vez de proyectar su recuadro.
- **D7 — `MapSection.tsx` es muy grande:** tiene 750 líneas y mezcla UI, GPS, video, inferencia y exportación. Conviene separarlo en servicios.
- **D8 — No hay pruebas unitarias:** se sugiere Vitest para nms, tracker y `mapTacoClassToCategory`.
- **Decisión de diseño existente:** la clase "Other" se mapea a "Plástico" en el mapa.

## 5. Lo que falta (pendiente para la "iteración 2")
- **Inicio de sesión y roles (RF01, RF02, RF21).** NO existe ningún login en el prototipo, y es lo que el equipo quiere agregar primero.
  Si se hace sin servidor, debe ser una demostración: usuarios de prueba guardados en el navegador con roles **Operador**, **Administrador** y **Colaborador**, mostrando solo las pestañas de cada rol. Hay que avisar en la UI que no es autenticación real.
- Validación y publicación de monitoreos por el administrador (RF07, RF19, RF20).
- Jornadas de limpieza con foto antes/después (RF13–RF18).
- Modo sin conexión (RF23), que implica incluir los WASM de ORT en la app.
- Filtro por playa (RF10).
- Si se implementa algo de esto, hay que actualizar en el informe la **matriz de cumplimiento** y la **tabla de pruebas**.

## 6. Métricas medidas (usar estas cifras)
- **Modelo sobre 189 imágenes de prueba de TACO (IoU ≥ 0,5):**
  - Todas las clases: precisión 44,3 %, exhaustividad 43,6 %, confianza promedio **53,4 %**. RNF01 exige ≥ 60 %, así que **NO cumple**.
  - Plástico: precisión 58,3 % y exhaustividad 52,7 %.
- **Tiempo de inferencia en el navegador:** 263–307 ms por foto.
- **Pruebas:**
  - 17 E2E con Playwright: 13 correctas y 4 defectos (D1–D4).
  - 8 de base de datos: 8 correctas.
- **Cumplimiento de 33 requerimientos:** 7 cumplidos, 8 parciales, 1 no cumplido (RNF01) y 17 pendientes.

## 7. Dónde están los entregables
Carpeta: `C:\Users\Usuario\Downloads\2 semestre 2026\Ing de soft 2\Proyecto final (examen)\Entrega\`
- `Informe_Final_Modulo4_VastumTerra.docx` / `.pdf`: 49 págs. Sigue las unidades del Módulo 4 e incluye una tabla de dónde está cada elemento pedido.
- `Presentacion_Modulo4_VastumTerra.pptx`: 20 slides, con notas por expositor. Orden: portada, problema, objetivos, arquitectura, UML, BD, demo, pruebas, resultados y conclusiones/recomendaciones.
- `codigo/vastumterra_schema.sql` y `codigo/vastumterra_pruebas_bd.sql`: PostgreSQL 16 + PostGIS 3, con las reglas de negocio como CHECK y triggers.
- `codigo/pruebas/`:
  - Scripts: `prueba_e2e_web.py` (Playwright) y `evaluar_modelo.py`.
  - Resultados en JSON y TXT.
  - Archivos de prueba: `foto_con_gps_mata_oscura.jpg` y `video_prueba_3_escenas.mp4`.
- `codigo/vastumterra_poc-detection_src.zip`: copia del código fuente.
- `diagramas/`: arquitectura web, VOPC de CU-02, secuencia de CU-02 y modelo de datos, en PNG y en su fuente `.dot`/`.mmd`.
- La versión anterior, centrada en la app móvil, quedó en `Copias\version_anterior_movil\` y no se usa.

## 8. Pendientes del lado humano
- Llenar y firmar la lista de validación con el usuario (Unidad 2, apartado 3) durante la demo.
- Para la demo usar la versión compilada (`npx vite build` + `npx vite preview`) o corregir D1 primero.
- Si se corrigen defectos o se agrega login, avisar para actualizar el informe y la PPT. Las capturas del mapa con satélite deben tomarse desde la PC del usuario, porque en el entorno de prueba las teselas no cargan.
