# Diseño Inicial de Interfaz Mobile — Sistema de Monitoreo de Residuos en Playas de Panamá

## Objetivo

Definir la estructura de navegación y experiencia de usuario para la aplicación móvil.

Este diseño corresponde a una primera versión conceptual enfocada en:

- Consulta de playas.
- Visualización en mapa.
- Acceso rápido a reportes recientes.
- Escalabilidad para futuras funciones de IA.
- Compatibilidad futura con captura de imágenes y detección automática de residuos.

---

# Estructura General

La aplicación utiliza una navegación inferior (Bottom Navigation Bar) permanente.

La barra inferior contiene 5 secciones:

1. Home
2. Mapa
3. Nuevo Reporte
4. Comparar
5. Perfil

---

# Navbar Inferior

## Home

Icono: Casa

Función:

Pantalla principal de información.

Contenido futuro:

- Resumen de actividad.
- Estadísticas rápidas.
- Alertas.
- Reportes recientes.

---

## Mapa

Icono: Mapa

Función:

Visualización geográfica de playas y reportes.

Esta será una de las pantallas principales de la aplicación.

---

## Nuevo Reporte

Icono: +

Función:

Crear un nuevo reporte.

Futuras funciones:

- Abrir cámara.
- Tomar fotografía.
- Ejecutar IA.
- Guardar reporte.

Será el acceso principal para captura de evidencia.

---

## Comparar

Icono: Comparación

Función:

Comparar fotografías.

Futuras capacidades:

- Antes vs Después.
- Resultados de limpieza.
- Comparación automática mediante IA.

---

## Perfil

Icono: Usuario

Función:

Gestión de cuenta.

Contenido futuro:

- Datos del usuario.
- Configuración.
- Cerrar sesión.
- Sincronización.

---

# Flujo Principal Actual

El diseño actual se centra principalmente en la sección:

Mapa

---

# Pantalla Mapa

Esta pantalla se divide en tres áreas principales.

## 1. Selector de Playa

Ubicado en la parte superior.

Componente:

Dropdown / Select.

Función:

Permitir elegir una playa específica.

Ejemplo:

```text
Seleccionar Playa
```

---

# Flujo del Selector

Usuario selecciona:

```text
Santa Catalina
```

↓

Sistema busca la playa

↓

Mapa realiza zoom automático

↓

Se centra en la ubicación

↓

Se actualizan los reportes asociados

---

# Lista de Playas

Ejemplos mostrados en el boceto:

- Mata Oscura
- Malena
- Santa Catalina

El sistema debe ser dinámico.

Las playas deben provenir de la base de datos.

No deben estar hardcodeadas.

---

# 2. Mapa Principal

Elemento central de la pantalla.

Tecnología prevista:

- MapLibre GL JS

Funciones:

- Visualizar playas.
- Mostrar reportes.
- Realizar zoom automático.
- Navegación geográfica.

---

# Comportamiento del Mapa

Cuando el usuario selecciona una playa:

```text
Seleccionar Playa
↓
Buscar Coordenadas
↓
Zoom Automático
↓
Centrar Mapa
```

---

# Ejemplo

Usuario selecciona:

```text
Santa Catalina
```

↓

Mapa se mueve automáticamente.

↓

Mapa muestra:

```text
Santa Catalina
Provincia de Veraguas
```

↓

Carga reportes cercanos.

---

# 3. Últimos Reportes

Ubicado debajo del mapa.

Sección tipo carrusel horizontal.

---

# Contenido del Reporte

Cada tarjeta contiene:

## Miniaturas

Imagen Antes

Imagen Después

---

## Información Detectada

Ejemplo:

```text
Plástico
Metal
Foam
```

Categorías identificadas por IA.

---

## Función

Permitir acceso rápido a reportes recientes relacionados con la playa seleccionada.

---

# Flujo Completo

```text
Abrir App
        ↓
Pantalla Mapa
        ↓
Seleccionar Playa
        ↓
Mapa hace Zoom
        ↓
Se cargan Reportes
        ↓
Usuario explora información
```

---

# Flujo Futuro de IA

Una vez implementada la detección:

```text
Tomar Foto
        ↓
YOLO11n + ONNX
        ↓
Detectar Residuos
        ↓
Guardar Resultado
        ↓
Mostrar en Últimos Reportes
```

---

# Flujo Futuro de Comparación

```text
Foto Antes
        ↓
Detección IA
        ↓
Foto Después
        ↓
Detección IA
        ↓
Comparación
        ↓
Porcentaje de Reducción
```

Ejemplo:

```text
Antes: 42 residuos

Después: 7 residuos

Reducción: 83%
```

---

# Diseño Visual Deseado

Inspiración:

- Apple Human Interface Guidelines
- Material Design 3
- Liquid Glass
- ArcGIS Mobile
- Google Maps

---

# Componentes Visuales

Navbar:

- efecto glassmorphism
- bordes redondeados
- flotante

Mapa:

- ocupa la mayor parte de la pantalla
- prioridad visual principal

Tarjetas:

- diseño moderno
- sombras suaves
- imágenes destacadas

Selector:

- simple
- rápido
- optimizado para una mano

---

# Prioridades de Desarrollo

## Versión 1

- Navbar
- Pantalla Mapa
- Selector de Playa
- Zoom Automático
- Lista de Reportes

---

## Versión 2

- Captura de Imagen
- Detección IA
- Bounding Boxes

---

## Versión 3

- Comparación Antes / Después

---

## Versión 4

- Dashboard Inteligente
- Estadísticas
- Mapas de Calor

---

# Objetivo Final

Construir una aplicación móvil donde el usuario pueda:

1. Seleccionar una playa.
2. Visualizar información geográfica.
3. Registrar evidencia fotográfica.
4. Detectar residuos automáticamente mediante IA.
5. Comparar resultados de limpieza.
6. Analizar el estado ambiental de las playas de Panamá.