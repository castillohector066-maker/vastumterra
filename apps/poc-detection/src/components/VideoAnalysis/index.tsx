import { useState, useRef, useEffect, useCallback } from 'react'
import { loadModel, runVideoFrame, isModelLoaded } from '../../services/onnxService'
import { IoUTracker } from '../../services/tracker'
import type { VideoTrack } from '../../types/detection'
import { getClassColor, DEFAULT_CONFIDENCE_THRESHOLD, DEFAULT_NMS_THRESHOLD } from '../../constants/tacoClasses'
import { Icon } from '../ui/Icon'
import ui from '../ui/ui.module.css'
import styles from './VideoAnalysis.module.css'

interface VideoAnalysisProps {
  /** Se llama al terminar o detener un análisis, con el total de detecciones acumuladas por cuadro. */
  onAnalysisComplete?: (totalDetections: number) => void
}

export function VideoAnalysis({ onAnalysisComplete }: VideoAnalysisProps = {}) {
  const onCompleteRef = useRef(onAnalysisComplete)
  onCompleteRef.current = onAnalysisComplete
  const videoRef    = useRef<HTMLVideoElement>(null)
  const canvasRef   = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [videoUrl,    setVideoUrl]    = useState<string | null>(null)
  const [videoName,   setVideoName]   = useState<string | null>(null)
  const [analyzing,   setAnalyzing]   = useState(false)
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [tracks,      setTracks]      = useState<VideoTrack[]>([])
  const [confThr,     setConfThr]     = useState(DEFAULT_CONFIDENCE_THRESHOLD)
  const [nmsThr,      setNmsThr]      = useState(DEFAULT_NMS_THRESHOLD)
  const [fps,         setFps]         = useState(5)
  const [infMs,       setInfMs]       = useState(0)
  const [finalCounts, setFinalCounts] = useState<Record<string, number> | null>(null)

  const cancelRef   = useRef(false)
  const rafRef      = useRef(0)
  const tracker     = useRef(new IoUTracker())
  const lastTs      = useRef(0)
  const busy        = useRef(false)
  const accumulated = useRef<Record<string, number>>({})

  // Sync canvas size with video element
  useEffect(() => {
    const video  = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    const sync = () => { canvas.width = video.clientWidth; canvas.height = video.clientHeight }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(video)
    return () => ro.disconnect()
  }, [videoUrl])

  // Draw tracks on canvas
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    for (const t of tracks) {
      const x = t.bbox.x1 * canvas.width
      const y = t.bbox.y1 * canvas.height
      const w = (t.bbox.x2 - t.bbox.x1) * canvas.width
      const h = (t.bbox.y2 - t.bbox.y1) * canvas.height
      const color = getClassColor(t.classId)

      ctx.strokeStyle = color
      ctx.lineWidth   = 2
      ctx.strokeRect(x, y, w, h)

      const label = `#${t.id} ${t.className} ${(t.confidence * 100).toFixed(0)}%`
      ctx.font = 'bold 12px monospace'
      const tw = ctx.measureText(label).width
      ctx.globalAlpha = 0.85
      ctx.fillStyle   = color
      ctx.fillRect(x, Math.max(0, y - 18), tw + 8, 18)
      ctx.globalAlpha = 1
      ctx.fillStyle   = '#000'
      ctx.fillText(label, x + 4, Math.max(14, y - 4))

      if (t.trail.length > 1) {
        ctx.beginPath()
        ctx.strokeStyle = color
        ctx.lineWidth   = 1.5
        ctx.globalAlpha = 0.5
        ctx.moveTo(t.trail[0][0] * canvas.width, t.trail[0][1] * canvas.height)
        for (const [tx, ty] of t.trail.slice(1))
          ctx.lineTo(tx * canvas.width, ty * canvas.height)
        ctx.stroke()
        ctx.globalAlpha = 1
      }
    }
  }, [tracks])

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setVideoUrl(URL.createObjectURL(file))
    setVideoName(file.name)
    setTracks([])
    setFinalCounts(null)
    setInfMs(0)
    accumulated.current = {}
    e.target.value = ''
  }

  const stopAnalysis = useCallback(() => {
    // El fin del video lo detectan el bucle y el evento 'ended': terminar una sola vez
    if (cancelRef.current) return
    cancelRef.current = true
    cancelAnimationFrame(rafRef.current)
    videoRef.current?.pause()
    setAnalyzing(false)
    setFinalCounts({ ...accumulated.current })
    setTracks([])
    onCompleteRef.current?.(Object.values(accumulated.current).reduce((a, b) => a + b, 0))
  }, [])

  async function startAnalysis() {
    const video = videoRef.current
    if (!video) return

    cancelRef.current = false
    tracker.current.reset()
    accumulated.current = {}
    setTracks([])
    setFinalCounts(null)
    setAnalyzing(true)

    try {
      if (!isModelLoaded()) {
        setModelStatus('loading')
        await loadModel()
        setModelStatus('ready')
      }
    } catch {
      setModelStatus('error')
      setAnalyzing(false)
      return
    }

    if (cancelRef.current) { setAnalyzing(false); return }

    const minInterval = 1000 / fps
    video.currentTime = 0
    await new Promise<void>(r => {
      if (video.readyState >= 2) { r(); return }
      video.addEventListener('canplay', () => r(), { once: true })
      setTimeout(r, 3000)
    })

    if (cancelRef.current) { setAnalyzing(false); return }
    video.play()

    const loop = (now: DOMHighResTimeStamp) => {
      if (cancelRef.current) return
      if (video.ended) { stopAnalysis(); return }

      if (!video.paused && !busy.current && now - lastTs.current >= minInterval) {
        lastTs.current = now
        busy.current   = true

        runVideoFrame(video, confThr, nmsThr)
          .then(({ detections, inferenceMs }) => {
            busy.current = false
            if (cancelRef.current) return

            const active = tracker.current.update(detections)
            setTracks([...active])
            setInfMs(inferenceMs)

            for (const t of active)
              accumulated.current[t.className] = (accumulated.current[t.className] ?? 0) + 1
          })
          .catch(() => { busy.current = false })
      }

      rafRef.current = requestAnimationFrame(loop)
    }

    video.addEventListener('ended', () => stopAnalysis(), { once: true })
    rafRef.current = requestAnimationFrame(loop)
  }

  const totalFinal = finalCounts
    ? Object.values(finalCounts).reduce((a, b) => a + b, 0)
    : 0

  return (
    <div className={styles.grid}>

      {/* ── Left: video + overlay ── */}
      <section className={styles.videoSection}>
        {videoUrl ? (
          <div className={`${styles.videoWrapper} ${analyzing ? styles.live : ''}`}>
            {analyzing && <span className={styles.liveTag}><span className={styles.liveDot} /> EN VIVO · {fps} fps</span>}
            <video
              ref={videoRef}
              src={videoUrl}
              className={styles.video}
              onLoadedMetadata={() => {
                const canvas = canvasRef.current
                const video  = videoRef.current
                if (canvas && video) {
                  canvas.width  = video.clientWidth
                  canvas.height = video.clientHeight
                }
              }}
            />
            <canvas ref={canvasRef} className={styles.canvas} />
          </div>
        ) : (
          <div className={styles.placeholder}>
            <span className={styles.placeholderIcon}><Icon name="video" size={30} /></span>
            <p className={styles.placeholderTitle}>Selecciona un video para analizar</p>
            <p className={styles.hint}>Detección y seguimiento de residuos cuadro a cuadro con YOLO11n-TACO</p>
            <button className={ui.btnPrimary} onClick={() => fileInputRef.current?.click()}>
              <Icon name="folder" size={15} /> Seleccionar video
            </button>
            <p className={styles.formats}>MP4 · WEBM · MOV · AVI</p>
          </div>
        )}
      </section>

      {/* ── Right: controls + results ── */}
      <aside className={styles.sidebar}>

        {/* Model status */}
        {modelStatus !== 'idle' && (
          <div className={`${ui.statusBox} ${ui[modelStatus]}`}>
            {modelStatus === 'loading' && <><span className={ui.spinner} /> Cargando modelo…</>}
            {modelStatus === 'ready'   && <><Icon name="check" size={15} /> Modelo listo</>}
            {modelStatus === 'error'   && <><Icon name="alert" size={15} /> Error al cargar el modelo</>}
          </div>
        )}

        {/* File picker */}
        <div className={styles.fileRow}>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            className={styles.fileInput}
            onChange={handleFile}
          />
          <button
            className={ui.btnSecondary}
            onClick={() => fileInputRef.current?.click()}
            disabled={analyzing}
          >
            <Icon name="folder" size={15} /> {videoUrl ? 'Cambiar video' : 'Seleccionar video'}
          </button>
          {videoName && (
            <span className={styles.videoName} title={videoName}>
              {videoName.length > 24 ? videoName.slice(0, 22) + '…' : videoName}
            </span>
          )}
        </div>

        {/* Config */}
        <div className={styles.controls}>
          <p className={styles.controlsTitle}><Icon name="sliders" size={14} /> Parámetros</p>
          <label className={styles.label}>
            Confianza mínima
            <div className={styles.sliderRow}>
              <input
                type="range" min={0.05} max={0.95} step={0.05}
                value={confThr}
                onChange={e => setConfThr(+e.target.value)}
                disabled={analyzing}
                className={styles.slider}
              />
              <span className={styles.sliderValue}>{confThr.toFixed(2)}</span>
            </div>
          </label>
          <label className={styles.label}>
            Umbral NMS
            <div className={styles.sliderRow}>
              <input
                type="range" min={0.1} max={0.9} step={0.05}
                value={nmsThr}
                onChange={e => setNmsThr(+e.target.value)}
                disabled={analyzing}
                className={styles.slider}
              />
              <span className={styles.sliderValue}>{nmsThr.toFixed(2)}</span>
            </div>
          </label>
          <label className={styles.label}>
            FPS de análisis
            <div className={styles.sliderRow}>
              <select
                value={fps}
                onChange={e => setFps(+e.target.value)}
                disabled={analyzing}
                className={styles.select}
              >
                {[2, 3, 5, 8, 10].map(v => (
                  <option key={v} value={v}>{v} fps</option>
                ))}
              </select>
            </div>
          </label>
        </div>

        {/* Analyze / Stop */}
        <div className={styles.actions}>
          {analyzing ? (
            <button className={ui.btnDanger} onClick={stopAnalysis}>
              <Icon name="stop" size={15} /> Detener análisis
            </button>
          ) : (
            <button
              className={ui.btnPrimary}
              onClick={startAnalysis}
              disabled={!videoUrl}
            >
              <Icon name="play" size={15} /> Analizar video
            </button>
          )}
        </div>

        {/* Live stats */}
        {analyzing && (
          <div className={styles.liveStats}>
            <Stat label="Tracks activos" value={String(tracks.length)} accent />
            <Stat label="Inferencia"     value={`${infMs.toFixed(0)} ms`} />
            <Stat label="Acumulados"
              value={String(Object.values(accumulated.current).reduce((a,b)=>a+b,0))}
              accent
            />
          </div>
        )}

        {/* Final results */}
        {finalCounts && (
          <div className={styles.results}>
            <div className={styles.resultsHeader}>
              <span className={styles.resultsTitle}>Análisis completado</span>
              <span className={styles.resultsTotal}>{totalFinal}</span>
            </div>
            {totalFinal === 0 ? (
              <p className={styles.noDetections}>No se detectaron residuos</p>
            ) : (
              Object.entries(finalCounts)
                .sort((a, b) => b[1] - a[1])
                .map(([cls, count]) => (
                  <div key={cls} className={styles.resultRow}>
                    <span>{cls}</span>
                    <span className={styles.resultCount}>{count}</span>
                  </div>
                ))
            )}
          </div>
        )}
      </aside>
    </div>
  )
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={`${styles.statValue} ${accent ? styles.statAccent : ''}`}>{value}</span>
    </div>
  )
}
