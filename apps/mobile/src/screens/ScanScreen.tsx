import { useState, useRef, useCallback, useEffect } from 'react'
import { takePhoto, pickFromGallery } from '../services/cameraService'
import { loadModel, runInference, isModelLoaded } from '../services/onnxService'
import { getCurrentLocation } from '../services/gpsService'
import { drawDetections } from '../utils/drawBoundingBoxes'
import type { Detection, GpsLocation } from '../types/detection'
import styles from './ScanScreen.module.css'

export function ScanScreen() {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [imgDims, setImgDims] = useState({ w: 0, h: 0 })
  const [detections, setDetections] = useState<Detection[]>([])
  const [inferenceTime, setInferenceTime] = useState<number | null>(null)
  const [location, setLocation] = useState<GpsLocation | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)

  const ensureModel = useCallback(async () => {
    if (isModelLoaded()) return
    setModelStatus('loading')
    try { await loadModel(); setModelStatus('ready') }
    catch (e) { setModelStatus('error'); throw new Error(`No se pudo cargar el modelo: ${(e as Error).message}`) }
  }, [])

  async function capture(fromGallery = false) {
    setError(null); setDetections([]); setInferenceTime(null)
    try {
      const photo = fromGallery ? await pickFromGallery() : await takePhoto()
      setImageUrl(photo.dataUrl)
      setImgDims({ w: photo.width, h: photo.height })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function analyze() {
    if (!imageUrl || !imgRef.current) return
    setError(null); setIsAnalyzing(true)
    try {
      await ensureModel()
      const [result, loc] = await Promise.all([
        runInference(imgRef.current),
        getCurrentLocation(),
      ])
      setDetections(result.detections)
      setInferenceTime(result.inferenceTime)
      setLocation(loc)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setIsAnalyzing(false)
    }
  }

  // Draw bounding boxes when detections update
  useEffect(() => {
    const canvas = canvasRef.current
    const img = imgRef.current
    if (!canvas || !img || detections.length === 0) return
    const sync = () => {
      canvas.width = img.clientWidth
      canvas.height = img.clientHeight
      drawDetections(canvas, detections, imgDims.w, imgDims.h)
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(img)
    return () => ro.disconnect()
  }, [detections, imgDims])

  const counts = new Map<string, number>()
  detections.forEach(d => counts.set(d.className, (counts.get(d.className) ?? 0) + 1))

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>VastumTerra</h1>
        {modelStatus === 'loading' && <span className={styles.badge}>Cargando modelo…</span>}
        {modelStatus === 'ready'   && <span className={`${styles.badge} ${styles.ready}`}>Modelo listo</span>}
      </header>

      {/* Image / Canvas area */}
      {imageUrl ? (
        <div className={styles.imageWrapper}>
          <img ref={imgRef} src={imageUrl} className={styles.image} alt="Captura" draggable={false} />
          <canvas ref={canvasRef} className={styles.canvas} />
        </div>
      ) : (
        <div className={styles.placeholder}>
          <span className={styles.placeholderIcon}>🏖️</span>
          <p>Toma una foto o selecciona una imagen</p>
        </div>
      )}

      {/* Error */}
      {error && <p className={styles.error}>{error}</p>}

      {/* Results summary */}
      {inferenceTime !== null && (
        <div className={styles.results}>
          <div className={styles.resultsHeader}>
            <span className={styles.total}>{detections.length} objetos detectados</span>
            <span className={styles.time}>{inferenceTime.toFixed(0)} ms</span>
          </div>
          {[...counts.entries()].sort((a,b) => b[1]-a[1]).map(([name, count]) => (
            <div key={name} className={styles.resultRow}>
              <span className={styles.className}>{name}</span>
              <span className={styles.count}>{count}</span>
            </div>
          ))}
          {location && (
            <p className={styles.gps}>
              GPS: {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
            </p>
          )}
        </div>
      )}

      {/* Action buttons */}
      <div className={styles.actions}>
        <button className={styles.btnSecondary} onClick={() => capture(false)}>📷 Cámara</button>
        <button className={styles.btnSecondary} onClick={() => capture(true)}>🖼️ Galería</button>
        <button className={styles.btnPrimary} onClick={analyze} disabled={!imageUrl || isAnalyzing}>
          {isAnalyzing ? 'Analizando…' : '🔍 Analizar'}
        </button>
      </div>
    </div>
  )
}
