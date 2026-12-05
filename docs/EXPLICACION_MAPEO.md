# Documentación de Implementación: Sistema de Mapeo Interactivo
## Proyecto: VastumTerra (Detección y Mapeo de Residuos en Playas)

Este documento detalla la justificación, el diseño técnico y el funcionamiento del módulo de mapeo interactivo incorporado a la aplicación web **VastumTerra**, centrado en la **Playa Mata Oscura** (coordenadas: `7.452262514716564, -80.92160224462114`), ubicada en la provincia de Veraguas, Panamá.

---

## 1. Justificación Tecnológica: Leaflet vs. Google My Maps

Durante el análisis del proyecto, se evaluaron dos alternativas para incorporar mapas:
1. **Google My Maps (Embebido mediante `iframe`):** Es una opción rápida de no-code, pero tiene limitaciones importantes para una aplicación web interactiva:
   - Es estático y corre de forma aislada en un `iframe`.
   - No se puede comunicar con la lógica de React ni con el modelo de inteligencia artificial de la app.
   - No permite que el usuario agregue puntos dinámicamente haciendo clic en el mapa y que las estadísticas de la aplicación se actualicen al instante.
2. **Leaflet (Integrado con React):** Es una librería de mapas de código abierto extremadamente ligera y potente:
   - **Interactividad bidireccional:** Podemos capturar clics directamente en las coordenadas geográficas reales de la playa para guardar nuevos reportes.
   - **Sin costo ni claves de API:** A diferencia de Google Maps API, Leaflet no requiere registrar tarjetas de crédito ni tokens que puedan caducar.
   - **Vista Satelital e Híbrida:** Se conectaron servicios de mapas base de **OpenStreetMap** (para calles/vectores) y **Esri World Imagery** (imágenes satelitales de alta resolución) para ver la costa de forma idéntica a Google Maps.
   - **Exportación Estructurada:** Permite exportar los datos mapeados a formato **GeoJSON**, un estándar de la industria GIS (Sistemas de Información Geográfica), lo que le da un gran peso técnico al proyecto.

---

## 2. Detalles de Implementación Técnica

### Ubicación Geográfica de Referencia
El mapa se inicializa y centra en las coordenadas de **Playa Mata Oscura**:
* **Latitud:** `7.452262514716564` (7° 27' 8.1" N)
* **Longitud:** `-80.92160224462114` (80° 55' 17.8" W)
* **Nivel de Zoom Inicial:** `15` (nivel óptimo para observar detalles de la línea costera).

### Capas del Mapa (Layers)
Se configuraron dos proveedores de mapas base:
* **Mapa de Calles:** OpenStreetMap (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`).
* **Imágenes Satelitales:** Esri World Imagery (`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`).

### Marcadores de Residuos Personalizados (`divIcon`)
Para evitar problemas comunes en Vite y Webpack con las rutas de las imágenes de marcadores predeterminados de Leaflet (`marker-icon.png`), se diseñó un generador dinámico de iconos basados en HTML y CSS (`L.divIcon`).
Los marcadores están clasificados por colores según la categoría de residuo (basado en el dataset TACO):
* 🟣 **Plástico:** Violeta (`#5433eb` / Color de marca)
* 🟢 **Vidrio:** Verde (`#10b981`)
* 🟠 **Metal:** Naranja (`#f59e0b`)
* 🔵 **Papel / Cartón:** Azul (`#3b82f6`)
* 🔴 **Otros (Redes de pesca, textil, etc.):** Rojo (`#ef4444`)

Cada marcador incluye un efecto de sombra y un borde blanco para destacar sobre el fondo satelital oscuro de la playa.

---

## 3. Funcionalidades del Módulo

1. **Delimitación de la Playa (Polígono Costero):** Se traza un polígono translúcido de color violeta a lo largo del litoral de Playa Mata Oscura para definir visualmente el área de estudio del proyecto.
2. **Registro de Residuos mediante Clic:** Al hacer clic en cualquier punto de la playa, la aplicación captura la latitud y longitud exactas del clic y despliega un popup interactivo que permite al usuario registrar un nuevo residuo seleccionando la categoría y el nivel de confianza.
3. **Panel de Estadísticas Dinámicas:**
   - **Contador Total:** Muestra el número total de residuos mapeados.
   - **Distribución por Categorías:** Muestra de forma gráfica la cantidad y porcentaje de cada tipo de residuo para identificar qué contaminante predomina.
   - **Índice de Urgencia:** Un algoritmo simple que calcula la urgencia de limpieza del sector basado en el tipo y acumulación de basura.
4. **Historial de Registros:** Un listado interactivo en el panel lateral que permite hacer clic en cualquier residuo registrado para centrar el mapa en su ubicación exacta o eliminarlo en caso de que ya haya sido recolectado.
5. **Exportación GeoJSON:** Permite descargar el mapa de calor y ubicación de residuos en un archivo `.geojson`. Este archivo se puede cargar directamente en herramientas profesionales como QGIS, ArcGIS o Google Earth.

---

## 4. Guía para Explicar este Módulo en tu Proyecto

Si tienes que presentar o sustentar este proyecto ante un jurado o profesores, te recomendamos estructurar tu explicación con estos 3 puntos clave:

### A. La Integración entre Inteligencia Artificial y Geolocalización (GIS)
* *"Nuestra aplicación no solo detecta los residuos en tiempo real usando el modelo YOLO entrenado con el dataset TACO, sino que además geolocaliza estos residuos. Esto permite crear mapas de calor de contaminación. Por ejemplo, en Playa Mata Oscura (coordenadas 7.45, -80.92), podemos registrar los puntos exactos donde los voluntarios o drones detectan basura marina."*

### B. Toma de Decisiones Basada en Datos
* *"Con el panel de estadísticas y distribución por tipo de residuo, las autoridades municipales o fundaciones ecológicas pueden saber qué tipo de contaminante abunda en cada zona. Si el 80% de los residuos registrados en Playa Mata Oscura son plásticos de un solo uso, se pueden implementar políticas específicas de prohibición de plásticos en la zona o colocar contenedores de reciclaje focalizados."*

### C. Escalabilidad y Datos Abiertos (Exportación GeoJSON)
* *"Pensando en la interoperabilidad de nuestro software, implementamos la exportación en formato GeoJSON. Esto significa que los datos recolectados por nuestra aplicación pueden ser descargados y cargados directamente en sistemas de información geográfica profesionales (como QGIS o ArcGIS) para que científicos o ministerios de ambiente realicen análisis geoespaciales más profundos."*

---

## 5. Integración con Drones: Georreferenciación Automática por Metadatos EXIF (GPS)

### ¿Cómo funciona la georreferenciación con fotos de drones?
Cuando un dron vuela sobre una playa y toma una fotografía aérea, la cámara del dron incrusta metadatos dentro del archivo de imagen en un estándar industrial llamado **EXIF (Exchangeable Image File Format)**. 
Entre estos metadatos, si el dron tiene módulo GPS, guarda con extrema precisión:
- **GPS Latitude** (Latitud)
- **GPS Longitude** (Longitud)
- **GPS Altitude** (Altitud)

### Flujo de Trabajo Técnico en la Web de VastumTerra
Hemos implementado un flujo automático en la aplicación web para procesar estas fotos de dron:
1. **Carga y Lectura de Metadatos (EXIF):** Cuando cargas una foto de dron en el panel derecho de la pestaña de Mapeo, la aplicación utiliza la librería `exifr` en JavaScript. Esta lee los bytes de la cabecera de la imagen (`APP1 segment` de JPEG) y extrae las coordenadas geográficas reales.
2. **Detección de Residuos (YOLO):** En paralelo, la imagen es decodificada e introducida al modelo de Inteligencia Artificial YOLO11n (corriendo localmente en formato ONNX en tu navegador). El modelo detecta y encuadra los residuos (por ejemplo: botellas de plástico, vidrios, metales).
3. **Mapeo Automatizado:**
   - Si la foto **contiene coordenadas GPS reales**, los residuos detectados por YOLO son guardados de forma automática y graficados en el mapa de Leaflet exactamente en la latitud y longitud donde el dron tomó la foto.
   - Si la foto **NO contiene coordenadas GPS** (por ejemplo, si subes una foto genérica descargada de internet para hacer la prueba), la app aplicará una **simulación inteligente de geolocalización**, colocando el residuo de manera aleatoria a lo largo del litoral arenoso de Playa Mata Oscura. Esto garantiza que puedas hacer demostraciones en tu sustentación incluso con imágenes de prueba sin metadatos.

### Cómo explicar la integración de Drones en tu exposición
* *"Para llevar el proyecto al siguiente nivel de automatización, diseñamos un flujo de procesamiento para drones. En lugar de registrar los residuos a mano, un dron de monitoreo ambiental puede volar de forma autónoma por la Playa Mata Oscura capturando fotos de la costa. Nuestra aplicación web procesa estas fotos de manera masiva, lee la ubicación GPS incrustada en las etiquetas EXIF del archivo y ejecuta la red neuronal YOLO. De esta manera, el mapa de contaminación de la playa se genera de forma 100% automatizada a partir de un solo vuelo de dron."*
