import { useState, useRef, useCallback, useEffect } from 'react'
import { ImageUploader } from './components/ImageUploader'
import { DetectionCanvas, DetectionCanvasHandle } from './components/DetectionCanvas'
import { ResultsPanel } from './components/ResultsPanel'
import { VideoAnalysis } from './components/VideoAnalysis'
import { MapSection } from './components/MapSection/MapSection'
import { LoginScreen } from './components/LoginScreen/LoginScreen'
import { Dashboard, type SessionActivity } from './components/Dashboard/Dashboard'
import { Icon, type IconName } from './components/ui/Icon'
import { ToastProvider, useToast } from './components/ui/Toast'
import { loadModel, runInference, isModelLoaded } from './services/onnxService'
import { loadImageFromFile } from './services/imageProcessingService'
import {
  getSession,
  logout,
  isMapReadOnly,
  ROLE_LABELS,
  ROLE_TABS,
  type AppMode,
  type Session,
} from './services/authService'
import { INITIAL_MARKERS, type WasteMarker } from './features/map/markers'
import type { Detection } from './types/detection'
import {
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_NMS_THRESHOLD,
} from './constants/tacoClasses'
import ui from './components/ui/ui.module.css'
import styles from './App.module.css'

type Mode = AppMode

const NAV: Record<Mode, { label: string; title: string; subtitle: string; icon: IconName }> = {
  dashboard: { label: 'Panel',  title: 'Centro de monitoreo',      subtitle: 'Resumen del mapeo y del estado del sistema', icon: 'dashboard' },
  image:     { label: 'Imagen', title: 'Detección en imagen',      subtitle: 'Analiza una fotografía con YOLO11n-TACO',      icon: 'image' },
  video:     { label: 'Video',  title: 'Análisis de video',        subtitle: 'Detección y seguimiento cuadro a cuadro',      icon: 'video' },
  map:       { label: 'Mapeo',  title: 'Mapa geoespacial',         subtitle: 'Zonas con residuos georreferenciadas',         icon: 'map' },
}

export default function App() {
  const [session, setSession] = useState<Session | null>(() => getSession())

  return (
    <ToastProvider>
      {!session ? (
        <LoginScreen onLogin={setSession} />
      ) : (
        <MainApp
          key={session.username}
          session={session}
          onLogout={() => { logout(); setSession(null) }}
        />
      )}
    </ToastProvider>
  )
}

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}

function MainApp({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const notify = useToast()
  const allowedTabs = ROLE_TABS[session.role]
  const [mode, setMode] = useState<Mode>(allowedTabs[0])
  const [navOpen, setNavOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const online = useOnline()

  // Datos compartidos entre el Panel y el Mapa
  const [markers, setMarkers] = useState<WasteMarker[]>(INITIAL_MARKERS)
  const [mapFocus, setMapFocus] = useState<{ lat: number; lng: number; ts: number } | null>(null)
  const [activity, setActivity] = useState<SessionActivity>({ imageRuns: [], videoRuns: 0 })
  const [modelReady, setModelReady] = useState(isModelLoaded())

  // Pestaña Imagen
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [imageDims, setImageDims] = useState({ w: 0, h: 0 })
  const [detections, setDetections] = useState<Detection[]>([])
  const [inferenceTime, setInferenceTime] = useState<number | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [confThreshold, setConfThreshold] = useState(DEFAULT_CONFIDENCE_THRESHOLD)
  const [nmsThreshold, setNmsThreshold] = useState(DEFAULT_NMS_THRESHOLD)

  const canvasRef = useRef<DetectionCanvasHandle>(null)
  const prevUrlRef = useRef<string | null>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)

  // El modelo también se carga desde Video y Mapeo: refrescar el indicador global
  useEffect(() => {
    if (modelReady) return
    const id = window.setInterval(() => { if (isModelLoaded()) setModelReady(true) }, 1000)
    return () => window.clearInterval(id)
  }, [modelReady])

  // Cerrar el menú de usuario al hacer clic fuera
  useEffect(() => {
    if (!userMenuOpen) return
    const close = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setUserMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [userMenuOpen])

  const goTo = useCallback((m: Mode) => {
    if (!allowedTabs.includes(m)) return
    setMode(m)
    setNavOpen(false)
    window.scrollTo({ top: 0 })
  }, [allowedTabs])

  const ensureModelLoaded = useCallback(async () => {
    if (isModelLoaded()) return
    setModelStatus('loading')
    try {
      await loadModel()
      setModelStatus('ready')
      setModelReady(true)
    } catch (e) {
      setModelStatus('error')
      throw new Error(`No se pudo cargar el modelo: ${(e as Error).message}`)
    }
  }, [])

  async function preloadModel() {
    try {
      await ensureModelLoaded()
      notify('Modelo YOLO11n-TACO cargado en el navegador.', 'success')
    } catch (e) {
      notify((e as Error).message, 'error')
    }
  }

  function handleImageSelected(file: File) {
    if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current)
    const url = URL.createObjectURL(file)
    prevUrlRef.current = url
    const img = new Image()
    img.onload = () => setImageDims({ w: img.naturalWidth, h: img.naturalHeight })
    img.src = url
    setImageFile(file)
    setImageUrl(url)
    setDetections([])
    setInferenceTime(null)
    setError(null)
  }

  async function handleAnalyze() {
    if (!imageFile || !imageUrl) return
    setError(null)
    setIsAnalyzing(true)
    try {
      await ensureModelLoaded()
      const img = await loadImageFromFile(imageFile)
      const result = await runInference(img, confThreshold, nmsThreshold)
      setDetections(result.detections)
      setInferenceTime(result.inferenceTime)
      const byClass: Record<string, number> = {}
      for (const d of result.detections) byClass[d.className] = (byClass[d.className] ?? 0) + 1
      setActivity(prev => ({
        ...prev,
        imageRuns: [...prev.imageRuns, { at: Date.now(), detections: result.detections.length, ms: result.inferenceTime, byClass }],
      }))
      notify(
        result.detections.length > 0
          ? `Análisis completado: ${result.detections.length} residuo(s) en ${result.inferenceTime.toFixed(0)} ms.`
          : 'Análisis completado: no se detectaron residuos con el umbral actual.',
        result.detections.length > 0 ? 'success' : 'info',
      )
    } catch (e) {
      setError((e as Error).message)
      setDetections([])
      setInferenceTime(null)
    } finally {
      setIsAnalyzing(false)
    }
  }

  function handleReset() {
    if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current)
    prevUrlRef.current = null
    setImageFile(null)
    setImageUrl(null)
    setImageDims({ w: 0, h: 0 })
    setDetections([])
    setInferenceTime(null)
    setError(null)
  }

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current)
    }
  }, [])

  const page = NAV[mode]
  const initials = session.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className={styles.shell}>
      {/* ── Navegación lateral ── */}
      <aside className={`${styles.nav} ${navOpen ? styles.navOpen : ''}`}>
        <div className={styles.brand}>
          <BrandMark />
          <div>
            <div className={styles.brandName}>VastumTerra</div>
            <div className={styles.brandSub}>Monitoreo geoespacial</div>
          </div>
          <button className={styles.navClose} onClick={() => setNavOpen(false)} aria-label="Cerrar menú">
            <Icon name="x" />
          </button>
        </div>

        <nav className={styles.navList}>
          <div className={styles.navSection}>Módulos</div>
          {allowedTabs.map(m => (
            <button
              key={m}
              className={`${styles.navItem} ${mode === m ? styles.navItemActive : ''}`}
              onClick={() => goTo(m)}
              aria-current={mode === m ? 'page' : undefined}
            >
              <Icon name={NAV[m].icon} size={18} />
              <span>{NAV[m].label}</span>
              {m === 'map' && markers.length > 0 && <span className={styles.navCount}>{markers.length}</span>}
            </button>
          ))}
        </nav>

        <div className={styles.navFooter}>
          <div className={styles.siteCard}>
            <div className={styles.siteLabel}><Icon name="pin" size={13} /> Sitio de estudio</div>
            <div className={styles.siteName}>Playa Mata Oscura</div>
            <div className={styles.siteMeta}>Mariato, Veraguas · Panamá</div>
            <div className={styles.siteCoords}>7.4523° N · 80.9216° O</div>
          </div>
          <div className={styles.demoNote}>
            <Icon name="shield" size={13} />
            Sesión de demostración: no es autenticación real.
          </div>
        </div>
      </aside>
      {navOpen && <div className={styles.scrim} onClick={() => setNavOpen(false)} />}

      {/* ── Contenido ── */}
      <div className={styles.main}>
        <header className={styles.topbar}>
          <button className={styles.menuBtn} onClick={() => setNavOpen(true)} aria-label="Abrir menú">
            <Icon name="menu" />
          </button>
          <div className={styles.pageHead}>
            <h1 className={styles.pageTitle}>{page.title}</h1>
            <p className={styles.pageSub}>{page.subtitle}</p>
          </div>

          <div className={styles.statusRow}>
            <span className={`${styles.pill} ${modelReady ? styles.pillOk : styles.pillIdle}`} title="Modelo de detección en el navegador">
              <span className={styles.pillDot} />
              <Icon name="cpu" size={14} />
              <span className={styles.pillText}>{modelReady ? 'Modelo listo' : 'Modelo sin cargar'}</span>
            </span>
            <span className={`${styles.pill} ${online ? styles.pillOk : styles.pillWarn}`} title="Conexión a Internet (mapas y motor de inferencia)">
              <span className={styles.pillDot} />
              <Icon name={online ? 'wifi' : 'wifiOff'} size={14} />
              <span className={styles.pillText}>{online ? 'En línea' : 'Sin conexión'}</span>
            </span>
          </div>

          <div className={styles.userWrap} ref={userMenuRef}>
            <button
              className={styles.userBtn}
              onClick={() => setUserMenuOpen(o => !o)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
            >
              <span className={styles.avatar}>{initials}</span>
              <span className={styles.userText}>
                <span className={styles.userName}>{session.name}</span>
                <span className={styles.userRole}>{ROLE_LABELS[session.role]}</span>
              </span>
              <Icon name="chevronDown" size={16} className={styles.userChevron} />
            </button>
            {userMenuOpen && (
              <div className={styles.userMenu} role="menu">
                <div className={styles.userMenuHead}>
                  <span className={styles.avatarLg}>{initials}</span>
                  <div>
                    <div className={styles.userName}>{session.name}</div>
                    <div className={styles.userMenuMeta}>@{session.username} · {ROLE_LABELS[session.role]}</div>
                  </div>
                </div>
                <div className={styles.userMenuNote}>
                  <span className={styles.demoTag}>Demo</span>
                  Usuarios de prueba guardados en este navegador. No es autenticación real.
                </div>
                <button className={styles.userMenuItem} role="menuitem" onClick={onLogout}>
                  <Icon name="logout" size={16} /> Cerrar sesión
                </button>
              </div>
            )}
          </div>
        </header>

        <div className={styles.body} key={mode}>
          {mode === 'dashboard' && (
            <Dashboard
              session={session}
              markers={markers}
              activity={activity}
              modelReady={modelReady}
              modelLoading={modelStatus === 'loading'}
              online={online}
              allowedTabs={allowedTabs}
              onNavigate={goTo}
              onPreloadModel={preloadModel}
              onFocusMarker={(m) => { setMapFocus({ lat: m.lat, lng: m.lng, ts: Date.now() }); goTo('map') }}
            />
          )}

          {mode === 'video' && allowedTabs.includes('video') && (
            <VideoAnalysis
              onAnalysisComplete={(total) => {
                setActivity(prev => ({ ...prev, videoRuns: prev.videoRuns + 1 }))
                notify(`Análisis de video terminado (${total} detecciones por cuadro).`, 'success')
              }}
            />
          )}

          {mode === 'map' && allowedTabs.includes('map') && (
            <MapSection
              readOnly={isMapReadOnly(session.role)}
              markers={markers}
              onMarkersChange={setMarkers}
              focus={mapFocus}
            />
          )}

          {mode === 'image' && allowedTabs.includes('image') && (
            <main className={styles.imageLayout}>
              <section className={styles.imageSection}>
                {!imageUrl ? (
                  <ImageUploader onImageSelected={handleImageSelected} />
                ) : (
                  <div className={styles.canvasFrame}>
                    <div className={styles.canvasBar}>
                      <Icon name="image" size={15} />
                      <span className={styles.canvasName} title={imageFile?.name}>{imageFile?.name}</span>
                      {imageDims.w > 0 && <span className={styles.canvasMeta}>{imageDims.w} × {imageDims.h} px</span>}
                      {isAnalyzing && <span className={styles.scanTag}><span className={ui.spinner} /> Analizando</span>}
                    </div>
                    <div className={`${styles.canvasStage} ${isAnalyzing ? styles.scanning : ''}`}>
                      <DetectionCanvas
                        ref={canvasRef}
                        imageUrl={imageUrl}
                        detections={detections}
                        imageNaturalWidth={imageDims.w}
                        imageNaturalHeight={imageDims.h}
                      />
                    </div>
                  </div>
                )}
              </section>

              <aside className={styles.sidebar}>
                {modelStatus !== 'idle' && (
                  <div className={`${ui.statusBox} ${ui[modelStatus]}`}>
                    {modelStatus === 'loading' && <><span className={ui.spinner} /> Cargando modelo…</>}
                    {modelStatus === 'ready' && <><Icon name="check" size={15} /> Modelo listo</>}
                    {modelStatus === 'error' && <><Icon name="alert" size={15} /> Error al cargar modelo</>}
                  </div>
                )}

                {error && <div className={`${ui.statusBox} ${ui.error}`}><Icon name="alert" size={15} />{error}</div>}

                <div className={styles.controls}>
                  <p className={styles.controlsTitle}><Icon name="sliders" size={14} /> Parámetros de detección</p>

                  <label className={styles.label}>
                    <span className={styles.labelRow}>
                      Confianza mínima
                      <span className={styles.sliderValue}>{confThreshold.toFixed(2)}</span>
                    </span>
                    <input
                      type="range"
                      min={0.05}
                      max={0.95}
                      step={0.05}
                      value={confThreshold}
                      onChange={(e) => setConfThreshold(Number(e.target.value))}
                      className={styles.slider}
                      style={{ ['--fill' as string]: `${((confThreshold - 0.05) / 0.9) * 100}%` }}
                    />
                  </label>

                  <label className={styles.label}>
                    <span className={styles.labelRow}>
                      Umbral NMS
                      <span className={styles.sliderValue}>{nmsThreshold.toFixed(2)}</span>
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.9}
                      step={0.05}
                      value={nmsThreshold}
                      onChange={(e) => setNmsThreshold(Number(e.target.value))}
                      className={styles.slider}
                      style={{ ['--fill' as string]: `${((nmsThreshold - 0.1) / 0.8) * 100}%` }}
                    />
                  </label>
                </div>

                <div className={styles.actions}>
                  <button
                    className={ui.btnPrimary}
                    onClick={handleAnalyze}
                    disabled={!imageUrl || isAnalyzing}
                  >
                    {isAnalyzing ? (
                      <><span className={ui.spinner} /> Analizando…</>
                    ) : (
                      <><Icon name="scan" size={16} /> Analizar imagen</>
                    )}
                  </button>
                  {imageUrl && (
                    <button className={ui.btnSecondary} onClick={handleReset} disabled={isAnalyzing}>
                      <Icon name="refresh" size={15} /> Nueva imagen
                    </button>
                  )}
                </div>

                <ResultsPanel
                  detections={detections}
                  inferenceTime={inferenceTime}
                  isAnalyzing={isAnalyzing}
                />
              </aside>
            </main>
          )}
        </div>
      </div>
    </div>
  )
}

function BrandMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="vtg" x1="0" y1="0" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2f7bff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="32" height="32" rx="9" fill="url(#vtg)" fillOpacity="0.16" stroke="url(#vtg)" strokeWidth="1.5" />
      <circle cx="17" cy="17" r="8" stroke="url(#vtg)" strokeWidth="1.5" />
      <circle cx="17" cy="17" r="3" fill="url(#vtg)" />
      <path d="M17 5v4M17 25v4M5 17h4M25 17h4" stroke="url(#vtg)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
