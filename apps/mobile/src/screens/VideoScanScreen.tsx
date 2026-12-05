import { useState, useRef, useEffect, useCallback } from 'react'
import { loadModel, runVideoFrame, isModelLoaded } from '../services/onnxService'
import { IoUTracker } from '../services/tracker'
import type { VideoTrack } from '../types/detection'
import { getClassColor, DEFAULT_CONFIDENCE_THRESHOLD } from '../constants/classes'
import styles from './VideoScanScreen.module.css'

export function VideoScanScreen() {
  const videoRef    = useRef<HTMLVideoElement>(null)
  const canvasRef   = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [videoUrl,   setVideoUrl]   = useState<string | null>(null)
  const [videoName,  setVideoName]  = useState<string | null>(null)
  const [analyzing,  setAnalyzing]  = useState(false)
  const [modelState, setModelState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [tracks,     setTracks]     = useState<VideoTrack[]>([])
  const [confThr,    setConfThr]    = useState(DEFAULT_CONFIDENCE_THRESHOLD)
  const [fps,        setFps]        = useState(5)
  const [infMs,      setInfMs]      = useState(0)
  const [finalCounts, setFinalCounts] = useState<Record<string, number> | null>(null)

  const cancelRef  = useRef(false)
  const rafRef     = useRef(0)
  const tracker    = useRef(new IoUTracker())
  const lastTs     = useRef(0)
  const busy       = useRef(false)
  const accumulated = useRef<Record<string, number>>({})

  // Keep canvas in sync with video element size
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

  // Draw bounding boxes + trails each time tracks change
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
      ctx.font = 'bold 11px monospace'
      const tw = ctx.measureText(label).width
      ctx.globalAlpha = 0.82
      ctx.fillStyle   = color
      ctx.fillRect(x, Math.max(0, y - 16), tw + 6, 16)
      ctx.globalAlpha = 1
      ctx.fillStyle   = '#000'
      ctx.fillText(label, x + 3, Math.max(12, y - 3))

      if (t.trail.length > 1) {
        ctx.beginPath()
        ctx.strokeStyle = color
        ctx.lineWidth   = 1.5
        ctx.globalAlpha = 0.55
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
    cancelRef.current = true
    cancelAnimationFrame(rafRef.current)
    videoRef.current?.pause()
    setAnalyzing(false)
    setFinalCounts({ ...accumulated.current })
    setTracks([])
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
        setModelState('loading')
        await loadModel()
        setModelState('ready')
      }
    } catch {
      setModelState('error')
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

        runVideoFrame(video, confThr)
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
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>Análisis de Video</h1>
        <div className={styles.badges}>
          {modelState === 'loading' && <span className={styles.badge}>Cargando modelo…</span>}
          {modelState === 'ready'   && <span className={`${styles.badge} ${styles.badgeReady}`}>Modelo listo</span>}
          {modelState === 'error'   && <span className={`${styles.badge} ${styles.badgeError}`}>Error</span>}
        </div>
      </header>

      {/* Video + overlay */}
      <div className={styles.videoWrapper}>
        {videoUrl ? (
          <>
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
          </>
        ) : (
          <div className={styles.placeholder}>
            <span className={styles.placeholderIcon}>🎬</span>
            <p>Selecciona un video para analizar</p>
            <p className={styles.hint}>Formatos: mp4, webm, mov, avi</p>
          </div>
        )}
      </div>

      {/* File picker + analyze button */}
      <div className={styles.actions}>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className={styles.fileInput}
          onChange={handleFile}
        />
        <button
          className={styles.btnSecondary}
          onClick={() => fileInputRef.current?.click()}
          disabled={analyzing}
        >
          📂 Seleccionar
        </button>
        {videoName && (
          <span className={styles.videoName} title={videoName}>
            {videoName.length > 22 ? videoName.slice(0, 20) + '…' : videoName}
          </span>
        )}
        <button
          className={analyzing ? styles.btnStop : styles.btnPrimary}
          onClick={analyzing ? stopAnalysis : startAnalysis}
          disabled={!videoUrl}
        >
          {analyzing ? '⏹ Detener' : '▶ Analizar'}
        </button>
      </div>

      {/* Config row */}
      <div className={styles.configRow}>
        <label className={styles.configLabel}>
          Confianza
          <select
            value={confThr}
            onChange={e => setConfThr(+e.target.value)}
            disabled={analyzing}
            className={styles.select}
          >
            {[0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.50].map(v => (
              <option key={v} value={v}>{(v * 100).toFixed(0)}%</option>
            ))}
          </select>
        </label>
        <label className={styles.configLabel}>
          FPS análisis
          <select
            value={fps}
            onChange={e => setFps(+e.target.value)}
            disabled={analyzing}
            className={styles.select}
          >
            {[2, 3, 5, 8, 10].map(v => <option key={v} value={v}>{v} fps</option>)}
          </select>
        </label>
      </div>

      {/* Live stats */}
      {analyzing && (
        <div className={styles.liveStats}>
          <div className={styles.liveStat}>
            <span className={styles.liveStatVal}>{tracks.length}</span>
            <span className={styles.liveStatLabel}>tracks activos</span>
          </div>
          <div className={styles.liveStat}>
            <span className={styles.liveStatVal}>{infMs.toFixed(0)} ms</span>
            <span className={styles.liveStatLabel}>inferencia</span>
          </div>
          <div className={styles.liveStat}>
            <span className={styles.liveStatVal}>
              {Object.values(accumulated.current).reduce((a, b) => a + b, 0)}
            </span>
            <span className={styles.liveStatLabel}>detectados</span>
          </div>
        </div>
      )}

      {/* Final results */}
      {finalCounts && (
        <div className={styles.results}>
          <div className={styles.resultsHeader}>
            <span className={styles.resultsTitle}>Análisis completado</span>
            <span className={styles.resultsTotal}>{totalFinal} detecciones</span>
          </div>
          {totalFinal === 0 ? (
            <p className={styles.noDetections}>No se detectaron residuos</p>
          ) : (
            Object.entries(finalCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([cls, count]) => (
                <div key={cls} className={styles.resultRow}>
                  <span className={styles.resultClass}>{cls}</span>
                  <span className={styles.resultCount}>{count}</span>
                </div>
              ))
          )}
        </div>
      )}
    </div>
  )
}
