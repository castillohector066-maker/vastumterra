import { useCallback, useRef, useState } from 'react'
import { BEACHES, distanceKm, isNearBeach } from '../constants/beaches'
import type { Beach } from '../constants/beaches'
import { takePhoto } from '../services/cameraService'
import { loadModel, runInference, isModelLoaded } from '../services/onnxService'
import { getCurrentLocation } from '../services/gpsService'
import { saveReport, generateId } from '../services/storageService'
import { drawDetections } from '../utils/drawBoundingBoxes'
import type { Detection, GpsLocation } from '../types/detection'
import styles from './ReportFormScreen.module.css'

type Step = 'select' | 'gps' | 'antes' | 'antes-result' | 'despues' | 'done'

interface Props { onClose: () => void }

export function ReportFormScreen({ onClose }: Props) {
  const [step, setStep] = useState<Step>('select')
  const [beach, setBeach] = useState<Beach>(BEACHES[0])
  const [gpsStatus, setGpsStatus] = useState<'checking' | 'ok' | 'far' | null>(null)
  const [userLoc, setUserLoc] = useState<GpsLocation | null>(null)

  const [beforeImage, setBeforeImage] = useState<string | null>(null)
  const [beforeDims, setBeforeDims] = useState({ w: 0, h: 0 })
  const [beforeDetections, setBeforeDetections] = useState<Detection[]>([])
  const [beforeTime, setBeforeTime] = useState(0)
  const [beforeLoc, setBeforeLoc] = useState<GpsLocation | null>(null)

  const [afterImage, setAfterImage] = useState<string | null>(null)
  const [afterLoc, setAfterLoc] = useState<GpsLocation | null>(null)
  const [locWarning, setLocWarning] = useState<string | null>(null)

  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const beforeCanvasRef = useRef<HTMLCanvasElement>(null)
  const beforeImgRef = useRef<HTMLImageElement>(null)

  const checkGps = useCallback(async () => {
    setGpsStatus('checking')
    setError(null)
    const loc = await getCurrentLocation()
    if (!loc) { setError('No se pudo obtener la ubicación. Activa el GPS.'); setGpsStatus(null); return }
    setUserLoc(loc)
    const near = isNearBeach(beach, loc.latitude, loc.longitude)
    setGpsStatus(near ? 'ok' : 'far')
  }, [beach])

  async function captureAntes() {
    setError(null); setLoading(true)
    try {
      const photo = await takePhoto()
      setBeforeImage(photo.dataUrl)
      setBeforeDims({ w: photo.width, h: photo.height })

      if (!isModelLoaded()) await loadModel()
      const img = new Image()
      img.src = photo.dataUrl
      await new Promise(r => { img.onload = r })
      const result = await runInference(img)
      setBeforeDetections(result.detections)
      setBeforeTime(result.inferenceTime)

      const loc = await getCurrentLocation()
      setBeforeLoc(loc)
      setStep('antes-result')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  function drawBefore() {
    const canvas = beforeCanvasRef.current
    const img = beforeImgRef.current
    if (!canvas || !img || beforeDetections.length === 0) return
    canvas.width = img.clientWidth
    canvas.height = img.clientHeight
    drawDetections(canvas, beforeDetections, beforeDims.w, beforeDims.h)
  }

  async function captureDespues() {
    setError(null); setLocWarning(null); setLoading(true)
    try {
      const photo = await takePhoto()
      setAfterImage(photo.dataUrl)
      const loc = await getCurrentLocation()
      setAfterLoc(loc)

      if (loc && beforeLoc) {
        const dist = distanceKm(loc.latitude, loc.longitude, beforeLoc.latitude, beforeLoc.longitude)
        if (dist > 0.5) setLocWarning(`Estás a ${(dist * 1000).toFixed(0)} m del punto inicial`)
      }
      if (loc && !isNearBeach(beach, loc.latitude, loc.longitude)) {
        setLocWarning(`Advertencia: no estás cerca de ${beach.name}`)
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function saveAndFinish() {
    if (!beforeImage || !afterImage || !beforeLoc || !afterLoc) return
    saveReport({
      id: generateId(),
      timestamp: new Date().toISOString(),
      beachId: beach.id,
      beachName: beach.name,
      beforeImage,
      beforeDetections,
      beforeInferenceTime: beforeTime,
      beforeLocation: beforeLoc,
      afterImage,
      afterLocation: afterLoc,
      notes: '',
    })
    setStep('done')
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.sheet}>

        <div className={styles.topBar}>
          <span className={styles.stepLabel}>{stepLabel(step)}</span>
          <button className={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* STEP: select */}
        {step === 'select' && (
          <div className={styles.content}>
            <p className={styles.instruction}>Selecciona la playa donde realizarás el reporte</p>
            <div className={styles.beachList}>
              {BEACHES.map(b => (
                <button
                  key={b.id}
                  className={`${styles.beachOption} ${beach.id === b.id ? styles.beachSelected : ''} ${!b.available ? styles.beachLocked : ''}`}
                  onClick={() => b.available && setBeach(b)}
                >
                  <span>🏖️ {b.name}</span>
                  {!b.available && <span className={styles.lock}>Pronto</span>}
                </button>
              ))}
            </div>
            <button className={styles.btnPrimary} onClick={() => { setStep('gps'); checkGps() }}>
              Verificar ubicación →
            </button>
          </div>
        )}

        {/* STEP: gps check */}
        {step === 'gps' && (
          <div className={styles.content}>
            {gpsStatus === 'checking' && (
              <div className={styles.center}>
                <span className={styles.spinner} />
                <p>Obteniendo ubicación GPS…</p>
              </div>
            )}
            {gpsStatus === 'ok' && (
              <div className={styles.center}>
                <span className={styles.bigIcon}>✅</span>
                <p className={styles.okText}>Estás en <strong>{beach.name}</strong></p>
                {userLoc && <p className={styles.coords}>{userLoc.latitude.toFixed(5)}, {userLoc.longitude.toFixed(5)}</p>}
                <button className={styles.btnPrimary} onClick={() => setStep('antes')}>Tomar foto "Antes" →</button>
              </div>
            )}
            {gpsStatus === 'far' && (
              <div className={styles.center}>
                <span className={styles.bigIcon}>⚠️</span>
                <p className={styles.warnText}>No estás cerca de <strong>{beach.name}</strong></p>
                {userLoc && (
                  <p className={styles.coords}>
                    Tu ubicación: {userLoc.latitude.toFixed(5)}, {userLoc.longitude.toFixed(5)}<br/>
                    Distancia: {distanceKm(userLoc.latitude, userLoc.longitude, beach.lat, beach.lng).toFixed(1)} km
                  </p>
                )}
                <button className={styles.btnSecondary} onClick={checkGps}>Reintentar</button>
                <button className={styles.btnGhost} onClick={() => setStep('antes')}>Continuar de todos modos</button>
              </div>
            )}
            {error && <p className={styles.error}>{error}</p>}
          </div>
        )}

        {/* STEP: antes capture */}
        {step === 'antes' && (
          <div className={styles.content}>
            <p className={styles.instruction}>Fotografía el área <strong>con residuos</strong> antes de limpiar</p>
            <div className={styles.photoPlaceholder}>
              <span className={styles.placeholderIcon}>📷</span>
              <p>Foto "Antes"</p>
            </div>
            {error && <p className={styles.error}>{error}</p>}
            <button className={styles.btnPrimary} onClick={captureAntes} disabled={loading}>
              {loading ? 'Analizando…' : '📷 Abrir cámara'}
            </button>
          </div>
        )}

        {/* STEP: antes result */}
        {step === 'antes-result' && beforeImage && (
          <div className={styles.content}>
            <div className={styles.imageWrapper}>
              <img
                ref={beforeImgRef}
                src={beforeImage}
                className={styles.photo}
                alt="antes"
                onLoad={drawBefore}
              />
              <canvas ref={beforeCanvasRef} className={styles.canvas} />
            </div>
            <div className={styles.resultBadge}>
              <span className={styles.resultCount}>{beforeDetections.length}</span>
              <span>residuos detectados · {beforeTime.toFixed(0)} ms</span>
            </div>
            {beforeDetections.length > 0 && (
              <div className={styles.detectionList}>
                {[...new Map(beforeDetections.map(d => [d.className, d])).values()].slice(0, 4).map(d => (
                  <span key={d.className} className={styles.detTag}>{d.className}</span>
                ))}
              </div>
            )}
            <button className={styles.btnPrimary} onClick={() => setStep('despues')}>
              Continuar → Foto "Después"
            </button>
          </div>
        )}

        {/* STEP: despues */}
        {step === 'despues' && (
          <div className={styles.content}>
            <p className={styles.instruction}>Fotografía <strong>el mismo lugar</strong> después de limpiar</p>
            {beforeImage && (
              <div className={styles.referenceRow}>
                <img src={beforeImage} className={styles.refThumb} alt="referencia" />
                <div className={styles.refLabel}>
                  <p className={styles.refTitle}>Referencia "Antes"</p>
                  <p className={styles.refHint}>Fotografía el mismo ángulo y área</p>
                </div>
              </div>
            )}
            {afterImage ? (
              <>
                <img src={afterImage} className={styles.photo} alt="después" />
                {locWarning && <p className={styles.warning}>⚠️ {locWarning}</p>}
                <button className={styles.btnPrimary} onClick={saveAndFinish}>Guardar reporte ✓</button>
                <button className={styles.btnGhost} onClick={() => { setAfterImage(null); setLocWarning(null) }}>Repetir foto</button>
              </>
            ) : (
              <>
                {error && <p className={styles.error}>{error}</p>}
                <button className={styles.btnPrimary} onClick={captureDespues} disabled={loading}>
                  {loading ? 'Procesando…' : '📷 Abrir cámara'}
                </button>
              </>
            )}
          </div>
        )}

        {/* STEP: done */}
        {step === 'done' && (
          <div className={styles.content}>
            <div className={styles.center}>
              <span className={styles.bigIcon}>🎉</span>
              <p className={styles.okText}>Reporte guardado</p>
              <p className={styles.coords}>{beach.name} · {new Date().toLocaleTimeString()}</p>
              {beforeImage && afterImage && (
                <div className={styles.finalImages}>
                  <img src={beforeImage} className={styles.finalThumb} alt="antes" />
                  <span>→</span>
                  <img src={afterImage} className={styles.finalThumb} alt="después" />
                </div>
              )}
              <button className={styles.btnPrimary} onClick={onClose}>Cerrar</button>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

function stepLabel(step: Step): string {
  const labels: Record<Step, string> = {
    select: 'Nuevo reporte',
    gps: 'Verificando ubicación',
    antes: 'Foto Antes',
    'antes-result': 'Detección completada',
    despues: 'Foto Después',
    done: 'Reporte guardado',
  }
  return labels[step]
}
