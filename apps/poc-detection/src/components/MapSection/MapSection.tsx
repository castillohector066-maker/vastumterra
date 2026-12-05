import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import exifr from 'exifr'
import heic2any from 'heic2any'
import { loadModel, runInference, isModelLoaded } from '../../services/onnxService'
import { loadImageFromFile } from '../../services/imageProcessingService'
import { DetectionCanvas } from '../DetectionCanvas'
import type { Detection } from '../../types/detection'
import { Icon } from '../ui/Icon'
import { useToast } from '../ui/Toast'
import ui from '../ui/ui.module.css'
import {
  computeMarkerStats,
  categoryColor,
  urgencyLabel,
  URGENCY_COLORS,
  URGENCY_LEVELS,
  WASTE_CATEGORIES,
  type Urgency,
  type WasteMarker,
} from '../../features/map/markers'
import styles from './MapSection.module.css'

interface DetectionPreview {
  imageUrl: string
  detections: Detection[]
  naturalWidth: number
  naturalHeight: number
  fileName: string
  lat: number
  lng: number
}

const beachPolygonCoords: L.LatLngExpression[] = [
  [7.471944, -80.939957], [7.466818, -80.936906], [7.461691, -80.933854],
  [7.456565, -80.930803], [7.451438, -80.927751], [7.446312, -80.924700],
  [7.441186, -80.921648], [7.436059, -80.918597], [7.436249, -80.918287],
  [7.441376, -80.921338], [7.446502, -80.924390], [7.451628, -80.927441],
  [7.456755, -80.930493], [7.461881, -80.933544], [7.467008, -80.936596],
  [7.472134, -80.939647],
]

// En contexto de playa, 'Other' casi siempre es plástico u otro residuo sólido.
// Bajamos umbral a 0.10 para capturar botellas con menor confianza.
function mapTacoClassToCategory(className: string): string {
  switch (className) {
    case 'Plastic':   return 'Plástico'
    case 'Glass':     return 'Vidrio'
    case 'Metal':     return 'Metal'
    case 'Cardboard':
    case 'Paper':     return 'Papel'
    case 'Other':
    default:          return 'Plástico' // En playa, residuo no clasificado = plástico
  }
}

// Extrae N frames de un archivo de video como HTMLImageElement[]
async function extractVideoFrames(file: File, frameCount = 6): Promise<HTMLImageElement[]> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    video.src = url
    video.muted = true
    video.preload = 'metadata'

    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo cargar el video')) }

    video.onloadedmetadata = () => {
      const duration = video.duration
      if (!duration || !isFinite(duration)) {
        URL.revokeObjectURL(url)
        reject(new Error('Video sin duración válida'))
        return
      }

      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 640
      const ctx = canvas.getContext('2d')!
      const frames: HTMLImageElement[] = []
      let currentFrame = 0

      // Distribuir los frames a lo largo del video
      const timestamps = Array.from({ length: frameCount }, (_, i) =>
        (duration / (frameCount + 1)) * (i + 1)
      )

      function seekNext() {
        if (currentFrame >= timestamps.length) {
          URL.revokeObjectURL(url)
          resolve(frames)
          return
        }
        video.currentTime = timestamps[currentFrame]
      }

      video.onseeked = () => {
        try {
          ctx.fillStyle = 'rgb(114,114,114)'
          ctx.fillRect(0, 0, 640, 640)
          const scale = Math.min(640 / video.videoWidth, 640 / video.videoHeight)
          const w = video.videoWidth * scale
          const h = video.videoHeight * scale
          ctx.drawImage(video, (640 - w) / 2, (640 - h) / 2, w, h)

          const img = new Image()
          img.onload = () => {
            frames.push(img)
            currentFrame++
            seekNext()
          }
          img.onerror = () => { currentFrame++; seekNext() }
          img.src = canvas.toDataURL('image/jpeg', 0.85)
        } catch {
          currentFrame++
          seekNext()
        }
      }

      seekNext()
    }
  })
}

interface MapSectionProps {
  /** Solo lectura (rol Colaborador): ve el mapa y las estadísticas, pero no registra ni borra. */
  readOnly?: boolean
  /** Registros del mapa (el estado vive en App para compartirlo con el Panel). */
  markers: WasteMarker[]
  onMarkersChange: React.Dispatch<React.SetStateAction<WasteMarker[]>>
  /** Ubicación a centrar al abrir el mapa (p. ej. desde "Zonas críticas" del Panel). */
  focus?: { lat: number; lng: number; ts: number } | null
}

const ALL_URGENCIES = new Set<Urgency>(URGENCY_LEVELS)

// Leaflet lanza "_leaflet_pos" si el mapa se destruye (cambio de pestaña) durante una
// animación de zoom: ignorar el fin de animación cuando el mapa ya no existe.
type ZoomEndPatch = { _onZoomTransitionEnd: () => void; _mapPane?: HTMLElement; __vtPatched?: boolean }
const mapProto = L.Map.prototype as unknown as ZoomEndPatch
if (!mapProto.__vtPatched) {
  const originalZoomEnd = mapProto._onZoomTransitionEnd
  mapProto._onZoomTransitionEnd = function (this: ZoomEndPatch) {
    if (!this._mapPane) return
    originalZoomEnd.call(this)
  }
  mapProto.__vtPatched = true
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

export function MapSection({ readOnly = false, markers, onMarkersChange: setMarkers, focus = null }: MapSectionProps) {
  const notify = useToast()
  const readOnlyRef = useRef(readOnly)
  readOnlyRef.current = readOnly
  const [urgencyFilter, setUrgencyFilter] = useState<Set<Urgency>>(ALL_URGENCIES)
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const visibleMarkers = useMemo(
    () => markers.filter(m => urgencyFilter.has(m.urgency) && (categoryFilter === 'all' || m.category === categoryFilter)),
    [markers, urgencyFilter, categoryFilter],
  )
  const isFiltered = urgencyFilter.size < URGENCY_LEVELS.length || categoryFilter !== 'all'
  const [pendingLocation, setPendingLocation] = useState<{ lat: number; lng: number } | null>(null)
  // Archivo pendiente de procesar cuando no hay GPS en el EXIF
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [showBeachOverlay, setShowBeachOverlay] = useState(false)
  const [isProcessingDrone, setIsProcessingDrone] = useState(false)
  const [droneStatusMsg, setDroneStatusMsg] = useState<{ text: string; type: 'info' | 'success' | 'error' | 'warning' } | null>(null)
  const [droneProgress, setDroneProgress] = useState<{ current: number; total: number } | null>(null)
  const [newCategory, setNewCategory] = useState<string>('Plástico')
  const [newConfidence, setNewConfidence] = useState<number>(0.85)
  const [newUrgency, setNewUrgency] = useState<'Baja' | 'Media' | 'Alta'>('Alta')
  const [detectionPreview, setDetectionPreview] = useState<DetectionPreview | null>(null)
  const previewUrlRef = useRef<string | null>(null)

  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerGroupRef = useRef<L.FeatureGroup | null>(null)
  const polygonLayerRef = useRef<L.Polygon | null>(null)

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return

    // maxNativeZoom = último nivel con imagen real; más allá Leaflet amplía esas teselas
    // en vez de pedir otras. En Playa Mata Oscura, Esri solo tiene imagen hasta el nivel 18:
    // en el 19 devuelve una tesela gris de "Map data not yet available".
    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, maxNativeZoom: 19, attribution: '© OpenStreetMap'
    })
    const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, maxNativeZoom: 18, attribution: 'Tiles © Esri'
    })

    const darkLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, maxNativeZoom: 19, subdomains: 'abcd', attribution: '© OpenStreetMap · © CARTO'
    })

    const map = L.map(mapContainerRef.current, {
      center: [7.4515, -80.9190], zoom: 14, layers: [satelliteLayer], zoomControl: false
    })
    mapRef.current = map

    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map)
    L.control.layers({ "Vista Satelital": satelliteLayer, "Vista Mapa": streetLayer, "Vista Oscura": darkLayer }, undefined, { position: 'topright' }).addTo(map)
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (readOnlyRef.current) return
      setPendingLocation({ lat: e.latlng.lat, lng: e.latlng.lng })
      // Si hay un archivo esperando ubicación, no abrir el form manual
    })
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map)

    return () => {
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null }
      // D1: en StrictMode el mapa se monta dos veces; las capas deben recrearse sobre el mapa nuevo
      markerGroupRef.current = null
      polygonLayerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (focus) mapRef.current?.setView([focus.lat, focus.lng], 17)
  }, [focus])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (showBeachOverlay) {
      if (!polygonLayerRef.current) {
        polygonLayerRef.current = L.polygon(beachPolygonCoords, {
          color: '#22c55e', fillColor: '#22c55e', fillOpacity: 0.16, dashArray: '6 6',
          weight: 2.5, lineJoin: 'round', lineCap: 'round'
        }).bindTooltip(
          '🌿 Zona de Conservación — Playa Mata Oscura',
          { sticky: true, className: 'conservation-tooltip', opacity: 1 }
        )
      }
      polygonLayerRef.current.addTo(map)
    } else {
      if (polygonLayerRef.current) polygonLayerRef.current.remove()
    }
  }, [showBeachOverlay])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!markerGroupRef.current) {
      markerGroupRef.current = L.featureGroup().addTo(map)
    }
    const markerGroup = markerGroupRef.current
    markerGroup.clearLayers()

    visibleMarkers.forEach(m => {
      const urgencyColor = URGENCY_COLORS[m.urgency]
      // Zona roja (círculo de ~18m de radio)
      L.circle([m.lat, m.lng], {
        radius: 18,
        color: '#ef4444',
        fillColor: '#ef4444',
        fillOpacity: 0.22,
        weight: 1.5,
      }).addTo(markerGroup)

      // Punto central: color según urgencia; las de urgencia alta pulsan
      const customIcon = L.divIcon({
        className: 'custom-map-marker',
        html: `<div class="vt-marker">${m.urgency === 'Alta' ? `<span class="vt-marker-pulse" style="background:${urgencyColor}"></span>` : ''}<span class="vt-marker-core" style="background:${urgencyColor}"></span></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
        popupAnchor: [0, -8],
      })

      const title = m.isDrone ? 'Detección automática' : m.isSample ? 'Registro de ejemplo' : 'Residuo mapeado'
      const popupHtml = `
        <div class="vt-pop">
          <div class="vt-pop-head">
            <span class="vt-pop-dot" style="background:${categoryColor(m.category)}"></span>
            <span class="vt-pop-title">${escapeHtml(m.category)}</span>
            <span class="vt-pop-tag">${title}</span>
          </div>
          <div class="vt-pop-row"><span>Confianza IA</span><b>${(m.confidence * 100).toFixed(0)}%</b></div>
          <div class="vt-pop-bar"><i style="width:${(m.confidence * 100).toFixed(0)}%"></i></div>
          <div class="vt-pop-row"><span>Gravedad</span><b style="color:${urgencyColor}">${m.urgency}</b></div>
          <div class="vt-pop-row"><span>Fecha</span><b>${escapeHtml(m.date)}</b></div>
          <div class="vt-pop-foot">${m.lat.toFixed(6)}, ${m.lng.toFixed(6)}</div>
        </div>`

      L.marker([m.lat, m.lng], { icon: customIcon, riseOnHover: true })
        .bindPopup(popupHtml, { className: 'vt-popup', maxWidth: 260 })
        .addTo(markerGroup)
    })

    if (pendingLocation) {
      const tempIcon = L.divIcon({
        className: 'temp-map-marker',
        html: `<div class="vt-marker vt-marker-pending"><span class="vt-marker-pulse"></span><span class="vt-marker-core"></span></div>`,
        iconSize: [16, 16], iconAnchor: [8, 8]
      })
      L.marker([pendingLocation.lat, pendingLocation.lng], { icon: tempIcon }).addTo(markerGroup)
    }
  }, [visibleMarkers, pendingLocation])

  const handleRecenter = () => {
    mapRef.current?.setView([7.452262514716564, -80.92160224462114], 15)
    setPendingLocation(null)
  }

  const handleFitAll = () => {
    const pts = visibleMarkers.map(m => [m.lat, m.lng] as L.LatLngTuple)
    if (pts.length === 0) return
    mapRef.current?.fitBounds(L.latLngBounds(pts), { padding: [48, 48], maxZoom: 17 })
  }

  const toggleUrgency = (u: Urgency) => {
    setUrgencyFilter(prev => {
      const next = new Set(prev)
      if (next.has(u)) next.delete(u); else next.add(u)
      return next.size === 0 ? new Set(ALL_URGENCIES) : next
    })
  }

  const clearFilters = () => { setUrgencyFilter(new Set(ALL_URGENCIES)); setCategoryFilter('all') }

  const handleFocusLog = (lat: number, lng: number) => {
    mapRef.current?.setView([lat, lng], 17)
  }

  const handleDeleteLog = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    setMarkers(prev => prev.filter(m => m.id !== id))
  }

  const handleResetLogs = () => {
    if (!window.confirm(`¿Eliminar los ${markers.length} registros del mapa? Esta acción no se puede deshacer.`)) return
    setMarkers([]); setPendingLocation(null)
    notify('Se eliminaron todos los registros del mapa.', 'info')
  }

  const handleSaveMarker = () => {
    if (!pendingLocation) return
    setMarkers(prev => [{
      id: Date.now().toString(),
      lat: pendingLocation.lat,
      lng: pendingLocation.lng,
      category: newCategory,
      confidence: newConfidence,
      urgency: newUrgency,
      date: new Date().toLocaleDateString('es-ES')
    }, ...prev])
    setPendingLocation(null)
    notify(`Residuo de tipo ${newCategory} registrado en el mapa.`, 'success')
  }

  // Ejecuta la inferencia YOLO en el archivo con las coordenadas dadas
  const processFileAtLocation = async (file: File, lat: number, lng: number, fromExif: boolean) => {
    setIsProcessingDrone(true)
    setDroneProgress(null)

    const isVideo = file.type.startsWith('video/')
    try {
      setDroneStatusMsg({ text: 'Cargando modelo YOLO11…', type: 'info' })
      if (!isModelLoaded()) await loadModel()

      let images: HTMLImageElement[]
      if (isVideo) {
        setDroneStatusMsg({ text: 'Extrayendo frames del video…', type: 'info' })
        images = await extractVideoFrames(file, 6)
        if (images.length === 0) throw new Error('No se pudieron extraer frames del video')
      } else {
        images = [await loadImageFromFile(file)]
      }

      setDroneStatusMsg({ text: `Analizando ${images.length} frame(s) con YOLO…`, type: 'info' })
      setDroneProgress({ current: 0, total: images.length })

      const allNewMarkers: WasteMarker[] = []
      let firstImageDetections: Detection[] = []
      for (let i = 0; i < images.length; i++) {
        setDroneProgress({ current: i + 1, total: images.length })
        const result = await runInference(images[i], 0.25, 0.45)
        if (i === 0) firstImageDetections = result.detections
        result.detections.forEach((det, idx) => {
          const jitterLat = lat + (Math.random() - 0.5) * 0.0003
          const jitterLng = lng + (Math.random() - 0.5) * 0.0003
          allNewMarkers.push({
            id: `drone-${Date.now()}-${i}-${idx}`,
            lat: jitterLat,
            lng: jitterLng,
            category: mapTacoClassToCategory(det.className),
            confidence: det.confidence,
            urgency: det.confidence > 0.60 ? 'Alta' : det.confidence > 0.35 ? 'Media' : 'Baja',
            date: `${new Date().toLocaleDateString('es-ES')} (${isVideo ? 'Video' : fromExif ? 'GPS-EXIF' : 'Manual'})`,
            isDrone: true
          })
        })
      }

      // Generar preview con imagen + bounding boxes (solo para imágenes, no video)
      if (!isVideo) {
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
        const url = URL.createObjectURL(file)
        previewUrlRef.current = url
        setDetectionPreview({
          imageUrl: url,
          detections: firstImageDetections,
          naturalWidth: images[0].naturalWidth,
          naturalHeight: images[0].naturalHeight,
          fileName: file.name,
          lat,
          lng,
        })
      }

      setDroneProgress(null)
      setPendingFile(null)
      setPendingLocation(null)

      if (allNewMarkers.length === 0) {
        setDroneStatusMsg({ text: `No se detectaron residuos en ${images.length} frame(s). Intenta con una imagen más clara.`, type: 'warning' })
        setTimeout(() => setDroneStatusMsg(null), 8000)
      } else {
        setMarkers(prev => [...allNewMarkers, ...prev])
        setDroneStatusMsg({
          text: `✓ ${allNewMarkers.length} residuo(s) detectado(s) en ${images.length} frame(s). Zonas rojas añadidas al mapa.`,
          type: 'success'
        })
        mapRef.current?.setView([lat, lng], 17)
        setTimeout(() => setDroneStatusMsg(null), 8000)
      }
    } catch (err) {
      setDroneProgress(null)
      setDroneStatusMsg({ text: `✗ Error: ${(err as Error).message}`, type: 'error' })
    } finally {
      setIsProcessingDrone(false)
    }
  }

  function isHeicFile(file: File) {
    return file.type === 'image/heic' || file.type === 'image/heif' ||
      /\.hei[cf]$/i.test(file.name)
  }

  async function readGpsExif(file: File): Promise<{ latitude: number; longitude: number; corrupt: boolean } | undefined> {
    try {
      const all = await exifr.parse(file, { gps: true, tiff: true, ifd0: {}, exif: true })
      if (!all) return undefined

      // Verificar si hay GPS pero con valores NaN (corrupción por Bluetooth en Windows)
      const hasGpsFields = all.GPSLatitude !== undefined || all.latitude !== undefined
      const lat = all.latitude ?? (Array.isArray(all.GPSLatitude)
        ? all.GPSLatitude[0] + all.GPSLatitude[1] / 60 + all.GPSLatitude[2] / 3600
        : all.GPSLatitude)
      const lng = all.longitude ?? (Array.isArray(all.GPSLongitude)
        ? all.GPSLongitude[0] + all.GPSLongitude[1] / 60 + all.GPSLongitude[2] / 3600
        : all.GPSLongitude)

      if (hasGpsFields && (isNaN(lat) || isNaN(lng))) {
        return { latitude: 0, longitude: 0, corrupt: true }
      }
      if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
        return { latitude: lat, longitude: lng, corrupt: false }
      }
    } catch { /* sin EXIF */ }
    return undefined
  }

  // Procesa imagen o video de dron
  const handleDroneUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    setDroneStatusMsg(null)
    setDroneProgress(null)
    setPendingFile(null)
    setPendingLocation(null)

    const isVideo = file.type.startsWith('video/')

    try {
      // Leer GPS EXIF antes de cualquier conversión (solo en imágenes)
      let gps: { latitude: number; longitude: number; corrupt: boolean } | undefined
      if (!isVideo) {
        gps = await readGpsExif(file)
      }

      // Convertir HEIC a JPEG para que el modelo YOLO pueda procesarlo
      let fileToProcess = file
      if (!isVideo && isHeicFile(file)) {
        setDroneStatusMsg({ text: 'Convirtiendo HEIC a JPEG…', type: 'info' })
        try {
          const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 }) as Blob
          fileToProcess = new File([blob], file.name.replace(/\.hei[cf]$/i, '.jpg'), { type: 'image/jpeg' })
        } catch {
          setDroneStatusMsg({ text: '✗ No se pudo convertir el archivo HEIC.', type: 'error' })
          return
        }
      }

      if (gps && !gps.corrupt && gps.latitude && gps.longitude) {
        setDroneStatusMsg({
          text: `✓ GPS detectado: ${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)}. Iniciando análisis…`,
          type: 'info'
        })
        await processFileAtLocation(fileToProcess, gps.latitude, gps.longitude, true)
        return
      }

      // Sin GPS en archivo → centrar mapa en la playa y pedir clic
      setPendingFile(fileToProcess)
      setDroneStatusMsg({
        text: '📍 Marca en el mapa dónde tomaste la foto y pulsa "Analizar aquí". (Nota: para GPS automático, cambia la cámara a formato JPG en Ajustes del S23 Ultra.)',
        type: 'warning'
      })
      // Centrar el mapa en la zona de trabajo para que el clic sea rápido
      mapRef.current?.setView([7.452262514716564, -80.92160224462114], 16)
    } catch (err) {
      setDroneStatusMsg({ text: `✗ Error: ${(err as Error).message}`, type: 'error' })
    }
  }

  const handleExportGeoJSON = () => {
    const geojson = {
      type: "FeatureCollection",
      features: markers.map(m => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [m.lng, m.lat] },
        properties: { category: m.category, confidence: m.confidence, urgency: m.urgency, date: m.date }
      }))
    }
    const dlAnchor = document.createElement('a')
    dlAnchor.setAttribute("href", "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(geojson, null, 2)))
    dlAnchor.setAttribute("download", `vastumterra_mapeo_${new Date().toISOString().slice(0, 10)}.geojson`)
    document.body.appendChild(dlAnchor)
    dlAnchor.click()
    dlAnchor.remove()
    notify(`GeoJSON exportado con ${markers.length} registro(s).`, 'success')
  }

  const stats = computeMarkerStats(markers)
  const totalResiduos = stats.total
  const avgConfidence = stats.avgConfidence
  const urgencyPercentage = stats.urgencyIndex
  const urgencyInfo = urgencyLabel(urgencyPercentage)
  const catCounts = stats.byCategory

  return (
    <div className={styles.container}>
      {/* Izquierda: mapa + filtros + vista previa */}
      <div className={styles.mapColumn}>
        <div className={styles.mapWrapper}>
          <div ref={mapContainerRef} className={styles.map} />

          <div className={styles.mapTopLeft}>
            <span className={styles.mapBadge}><span className={styles.liveDot} /> Playa Mata Oscura</span>
            <span className={styles.mapCount}>
              {visibleMarkers.length}{isFiltered ? ` de ${markers.length}` : ''} registro{visibleMarkers.length === 1 ? '' : 's'}
            </span>
            {!readOnly && (
              <span className={`${styles.mapHint} ${pendingFile ? styles.mapHintActive : ''}`}>
                <Icon name="crosshair" size={14} />
                {pendingFile ? 'Haz clic donde se tomó la foto' : 'Clic en el mapa para registrar un residuo'}
              </span>
            )}
          </div>

          <div className={styles.mapTools}>
            <button className={styles.mapTool} onClick={handleFitAll} disabled={visibleMarkers.length === 0} title="Ver todos los registros">
              <Icon name="target" size={17} />
            </button>
            <button className={styles.mapTool} onClick={handleRecenter} title="Centrar en Playa Mata Oscura">
              <Icon name="pin" size={17} />
            </button>
          </div>

          <div className={styles.legend}>
            <div className={styles.legendTitle}>Leyenda</div>
            {URGENCY_LEVELS.map(u => (
              <div key={u} className={styles.legendRow}>
                <span className={styles.legendDot} style={{ background: URGENCY_COLORS[u] }} /> Urgencia {u.toLowerCase()}
              </div>
            ))}
            <div className={styles.legendRow}><span className={styles.legendZone} /> Zona con residuos</div>
            {showBeachOverlay && <div className={styles.legendRow}><span className={styles.legendArea} /> Área protegida</div>}
            {pendingLocation && <div className={styles.legendRow}><span className={styles.legendDot} style={{ background: 'var(--accent-2)' }} /> Ubicación elegida</div>}
          </div>
        </div>

        {/* Filtros */}
        <div className={styles.filterBar}>
          <span className={styles.filterLabel}><Icon name="filter" size={14} /> Filtros</span>
          <div className={styles.chipGroup} role="group" aria-label="Filtrar por urgencia">
            {URGENCY_LEVELS.map(u => (
              <button
                key={u}
                className={`${styles.chip} ${urgencyFilter.has(u) ? styles.chipOn : ''}`}
                onClick={() => toggleUrgency(u)}
                aria-pressed={urgencyFilter.has(u)}
              >
                <span className={styles.chipDot} style={{ background: URGENCY_COLORS[u] }} />
                {u}
                <span className={styles.chipCount}>{stats.byUrgency[u]}</span>
              </button>
            ))}
          </div>
          <select
            className={styles.filterSelect}
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            aria-label="Filtrar por tipo"
          >
            <option value="all">Todos los tipos</option>
            {WASTE_CATEGORIES.map(c => <option key={c.name} value={c.name}>{c.name} ({catCounts[c.name] ?? 0})</option>)}
          </select>
          {isFiltered && (
            <button className={styles.clearBtn} onClick={clearFilters}><Icon name="x" size={13} /> Limpiar</button>
          )}
          <label className={styles.switch}>
            <input type="checkbox" checked={showBeachOverlay} onChange={e => setShowBeachOverlay(e.target.checked)} />
            <span className={styles.switchTrack}><span className={styles.switchThumb} /></span>
            Área protegida
          </label>
        </div>

        {/* Vista previa de imagen con recuadros */}
        {detectionPreview && (
          <div className={styles.previewPanel}>
            <div className={styles.previewHeader}>
              <span className={styles.previewTitle}>
                <Icon name="scan" size={15} /> Detecciones — {detectionPreview.fileName}
              </span>
              <span className={styles.previewCoords}>
                {detectionPreview.lat.toFixed(5)}, {detectionPreview.lng.toFixed(5)}
              </span>
              <button
                className={styles.previewClose}
                aria-label="Cerrar vista previa"
                onClick={() => {
                  if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
                  previewUrlRef.current = null
                  setDetectionPreview(null)
                }}
              ><Icon name="x" size={15} /></button>
            </div>
            <div className={styles.previewCanvas}>
              <DetectionCanvas
                imageUrl={detectionPreview.imageUrl}
                detections={detectionPreview.detections}
                imageNaturalWidth={detectionPreview.naturalWidth}
                imageNaturalHeight={detectionPreview.naturalHeight}
              />
            </div>
            {detectionPreview.detections.length === 0 && (
              <p className={styles.previewEmpty}>No se detectaron residuos en esta imagen.</p>
            )}
          </div>
        )}
      </div>

      {/* Derecha: controles */}
      <div className={styles.sidebar}>

        {readOnly && (
          <div className={`${ui.statusBox} ${ui.info}`}>
            <Icon name="eye" size={15} />
            <span><strong>Modo consulta.</strong> Tu rol puede ver el mapa, las zonas críticas y exportar los datos, pero no registrar ni eliminar residuos.</span>
          </div>
        )}

        {/* Carga de foto o video */}
        {!readOnly && <div className={styles.panel}>
          <h3 className={styles.panelTitle}><Icon name="sparkles" size={15} /> Análisis automático <span className={styles.panelTag}>YOLO + GPS</span></h3>
          <p className={styles.panelDescription}>
            Sube una <strong>foto</strong> o <strong>video</strong> del área. Se detectan los residuos y se marcan las zonas en el mapa.
          </p>

          {droneStatusMsg && (
            <div className={`${ui.statusBox} ${ui[droneStatusMsg.type]}`} style={{ marginBottom: 12 }}>
              {isProcessingDrone && <span className={ui.spinner} />}
              <span>{droneStatusMsg.text}</span>
            </div>
          )}

          {droneProgress && (
            <div className={styles.progress}>
              <div className={styles.progressTop}>
                <span>Analizando cuadros…</span>
                <span>{droneProgress.current}/{droneProgress.total}</span>
              </div>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${(droneProgress.current / droneProgress.total) * 100}%` }} />
              </div>
            </div>
          )}

          <label className={`${styles.droneDropzone} ${isProcessingDrone ? styles.dropzoneBusy : ''}`} htmlFor="drone-file-input">
            <span className={styles.dropzoneIcon}>{isProcessingDrone ? <span className={ui.spinner} /> : <Icon name="upload" size={20} />}</span>
            <span className={styles.dropzoneText}>{isProcessingDrone ? 'Procesando…' : 'Seleccionar foto o video'}</span>
            <span className={styles.dropzoneSub}>JPG · PNG · HEIC · MP4 · MOV · WEBM</span>
            <input
              type="file"
              id="drone-file-input"
              accept="image/*,video/*"
              disabled={isProcessingDrone}
              onChange={handleDroneUpload}
              style={{ display: 'none' }}
            />
          </label>
        </div>}

        {/* Panel según estado */}
        {pendingLocation && pendingFile ? (
          /* Archivo sin GPS: usuario marcó la ubicación → confirmar análisis */
          <div className={`${styles.panel} ${styles.panelAccent}`}>
            <h3 className={styles.panelTitle}><Icon name="pin" size={15} /> Ubicación seleccionada</h3>
            <p className={styles.panelDescription}>
              <strong>{pendingFile.name}</strong><br />
              <span className={styles.mono}>{pendingLocation.lat.toFixed(5)}, {pendingLocation.lng.toFixed(5)}</span><br />
              ¿Es la ubicación correcta? Pulsa analizar para continuar.
            </p>
            <div className={styles.row}>
              <button
                className={ui.btnPrimary}
                style={{ flex: 1 }}
                onClick={() => {
                  if (pendingFile && pendingLocation) {
                    processFileAtLocation(pendingFile, pendingLocation.lat, pendingLocation.lng, false)
                  }
                }}
              >
                <Icon name="scan" size={15} /> Analizar aquí
              </button>
              <button
                className={ui.btnSecondary}
                style={{ flex: 1 }}
                onClick={() => { setPendingFile(null); setPendingLocation(null); setDroneStatusMsg(null) }}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : pendingLocation && !pendingFile ? (
          /* Clic manual sin archivo: registrar residuo a mano */
          <div className={`${styles.panel} ${styles.panelAccent} ${styles.registrationForm}`}>
            <h3 className={styles.panelTitle}><Icon name="plus" size={15} /> Registrar residuo manual</h3>
            <p className={styles.coordsLine}>
              <Icon name="pin" size={13} />
              <span className={styles.mono}>{pendingLocation.lat.toFixed(6)}, {pendingLocation.lng.toFixed(6)}</span>
            </p>
            <div className={styles.form}>
              <label className={styles.fieldLabel}>
                Categoría
                <select value={newCategory} onChange={e => setNewCategory(e.target.value)} className={styles.selectInput}>
                  {WASTE_CATEGORIES.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
              </label>
              <label className={styles.fieldLabel}>
                <span className={styles.fieldRow}>Confianza IA <span className={styles.mono}>{(newConfidence * 100).toFixed(0)}%</span></span>
                <input type="range" min={0.5} max={1.0} step={0.05} value={newConfidence}
                  onChange={e => setNewConfidence(Number(e.target.value))}
                  className={styles.range} />
              </label>
              <div className={styles.fieldLabel}>
                Urgencia
                <div className={styles.segmented}>
                  {(['Baja', 'Media', 'Alta'] as const).map(level => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setNewUrgency(level)}
                      className={`${styles.segment} ${newUrgency === level ? styles.segmentOn : ''}`}
                      style={newUrgency === level ? { background: URGENCY_COLORS[level], borderColor: URGENCY_COLORS[level] } : undefined}
                      aria-pressed={newUrgency === level}
                    >{level}</button>
                  ))}
                </div>
              </div>
              <div className={styles.row}>
                <button className={ui.btnPrimary} style={{ flex: 1 }} onClick={handleSaveMarker}><Icon name="check" size={15} /> Guardar</button>
                <button className={ui.btnSecondary} style={{ flex: 1 }} onClick={() => setPendingLocation(null)}>Cancelar</button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Estadísticas */}
            <div className={styles.panel}>
              <h3 className={styles.panelTitle}><Icon name="activity" size={15} /> Estadísticas de playa</h3>
              <div className={styles.statsGrid}>
                <div className={styles.statCard}>
                  <div className={styles.statLabel}>Residuos mapeados</div>
                  <div className={styles.statVal}>{totalResiduos}</div>
                </div>
                <div className={styles.statCard}>
                  <div className={styles.statLabel}>Confianza media</div>
                  <div className={styles.statVal}>{(avgConfidence * 100).toFixed(0)}%</div>
                </div>
              </div>
              <div className={styles.urgencyBlock}>
                <div className={styles.urgencyHead}>
                  <span>Índice de urgencia</span>
                  <strong style={{ color: urgencyInfo.color }}>{urgencyInfo.text} · {urgencyPercentage.toFixed(0)}%</strong>
                </div>
                <div className={styles.urgencyBar}>
                  <div className={styles.urgencyFill} style={{ width: `${urgencyPercentage}%`, background: urgencyInfo.color, boxShadow: `0 0 12px ${urgencyInfo.color}` }} />
                </div>
              </div>
              <div className={styles.categoryList}>
                <div className={styles.statLabel}>Distribución por tipo</div>
                {WASTE_CATEGORIES.map(cat => {
                  const n = catCounts[cat.name] ?? 0
                  return (
                    <button
                      key={cat.name}
                      className={`${styles.categoryItem} ${categoryFilter === cat.name ? styles.categoryItemOn : ''}`}
                      onClick={() => setCategoryFilter(categoryFilter === cat.name ? 'all' : cat.name)}
                      title={`Filtrar por ${cat.name}`}
                    >
                      <span className={styles.categoryNameRow}>
                        <span className={styles.colorDot} style={{ backgroundColor: cat.color }} />
                        <span>{cat.name}</span>
                      </span>
                      <span className={styles.categoryBar}><i style={{ width: `${totalResiduos ? (n / totalResiduos) * 100 : 0}%`, background: cat.color }} /></span>
                      <span className={styles.categoryCount}>{n}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Registro */}
            <div className={styles.panel}>
              <h3 className={styles.panelTitle}>
                <Icon name="layers" size={15} /> Registro de residuos
                <span className={styles.panelTag}>{visibleMarkers.length}{isFiltered ? `/${markers.length}` : ''}</span>
              </h3>
              <div className={styles.logListWrapper}>
                {visibleMarkers.length === 0 ? (
                  <div className={styles.emptyLogs}>{markers.length === 0 ? 'No hay residuos registrados.' : 'Ningún registro coincide con los filtros.'}</div>
                ) : (
                  <ul className={styles.logList}>
                    {visibleMarkers.map(m => (
                      <li key={m.id} className={styles.logItem} onClick={() => handleFocusLog(m.lat, m.lng)} title="Ver en el mapa">
                        <span className={styles.logDot} style={{ background: URGENCY_COLORS[m.urgency] }} />
                        <div className={styles.logItemInfo}>
                          <div className={styles.logItemTitle}>
                            {m.category} <span className={styles.logConf}>{(m.confidence * 100).toFixed(0)}%</span>
                            {m.isSample && <span className={styles.sampleTag}>ejemplo</span>}
                          </div>
                          <div className={styles.logItemSub}>Urgencia {m.urgency.toLowerCase()} · {m.date}</div>
                        </div>
                        {!readOnly && <button className={styles.deleteBtn} onClick={e => handleDeleteLog(e, m.id)} aria-label="Eliminar registro" title="Eliminar"><Icon name="trash" size={14} /></button>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}

        {/* Acciones globales */}
        <div className={styles.actions}>
          <button className={ui.btnPrimary} onClick={handleExportGeoJSON} disabled={markers.length === 0}>
            <Icon name="download" size={15} /> Exportar GeoJSON
          </button>
          <button className={ui.btnSecondary} onClick={handleRecenter}>
            <Icon name="pin" size={15} /> Centrar Playa Mata Oscura
          </button>
          {!readOnly && markers.length > 0 && (
            <button className={ui.btnDanger} onClick={handleResetLogs}>
              <Icon name="trash" size={15} /> Limpiar todo
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
