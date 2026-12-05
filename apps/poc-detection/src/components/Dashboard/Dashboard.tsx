import { useEffect, useMemo, useState } from 'react'
import { Icon, type IconName } from '../ui/Icon'
import { useCountUp } from '../ui/useCountUp'
import ui from '../ui/ui.module.css'
import {
  computeMarkerStats,
  urgencyLabel,
  URGENCY_COLORS,
  URGENCY_LEVELS,
  WASTE_CATEGORIES,
  type WasteMarker,
} from '../../features/map/markers'
import {
  TACO_CLASSES,
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_NMS_THRESHOLD,
  MODEL_INPUT_SIZE,
} from '../../constants/tacoClasses'
import { isMapReadOnly, ROLE_LABELS, type AppMode, type Session } from '../../services/authService'
import styles from './Dashboard.module.css'

export interface ImageRun {
  at: number
  detections: number
  ms: number
  byClass: Record<string, number>
}

export interface SessionActivity {
  imageRuns: ImageRun[]
  videoRuns: number
}

interface DashboardProps {
  session: Session
  markers: WasteMarker[]
  activity: SessionActivity
  modelReady: boolean
  modelLoading: boolean
  online: boolean
  allowedTabs: AppMode[]
  onNavigate: (mode: AppMode) => void
  onPreloadModel: () => void
  onFocusMarker: (m: WasteMarker) => void
}

export function Dashboard({
  session, markers, activity, modelReady, modelLoading, online, allowedTabs,
  onNavigate, onPreloadModel, onFocusMarker,
}: DashboardProps) {
  const stats = useMemo(() => computeMarkerStats(markers), [markers])
  const level = urgencyLabel(stats.urgencyIndex)
  const firstName = session.name.split(' ')[0]
  const critical = useMemo(
    () => markers
      .filter(m => m.urgency === 'Alta')
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 5),
    [markers],
  )

  const runs = activity.imageRuns
  const imgDetections = runs.reduce((a, r) => a + r.detections, 0)
  const avgMs = runs.length ? runs.reduce((a, r) => a + r.ms, 0) / runs.length : 0

  return (
    <div className={styles.dash}>
      {/* ── Bienvenida ── */}
      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <span className={styles.heroEyebrow}>
            <span className={styles.liveDot} /> Centro de monitoreo · Playa Mata Oscura
          </span>
          <h2 className={styles.heroTitle}>Hola, {firstName}</h2>
          <p className={styles.heroText}>
            Detección de residuos sólidos con visión artificial y mapeo georreferenciado de zonas críticas en la costa de Mariato, Veraguas.
            Sesión iniciada como <strong>{ROLE_LABELS[session.role]}</strong>.
          </p>
          <div className={styles.heroActions}>
            {allowedTabs.includes('image') && (
              <button className={ui.btnPrimary} onClick={() => onNavigate('image')}>
                <Icon name="scan" size={16} /> Analizar imagen
              </button>
            )}
            {allowedTabs.includes('map') && (
              <button className={ui.btnSecondary} onClick={() => onNavigate('map')}>
                <Icon name="map" size={16} /> Abrir mapa
              </button>
            )}
            {allowedTabs.includes('video') && (
              <button className={ui.btnSecondary} onClick={() => onNavigate('video')}>
                <Icon name="video" size={16} /> Analizar video
              </button>
            )}
          </div>
        </div>

        <div className={styles.radar} aria-label={`${stats.byUrgency.Alta} zonas de urgencia alta`}>
          <div className={styles.radarSweep} />
          <div className={styles.radarRing} />
          <div className={styles.radarRing2} />
          <div className={styles.radarCenter}>
            <span className={styles.radarValue}>{stats.byUrgency.Alta}</span>
            <span className={styles.radarLabel}>zonas críticas</span>
          </div>
        </div>
      </section>

      {stats.samples > 0 && (
        <div className={`${ui.statusBox} ${ui.info} ${styles.sampleNote}`}>
          <Icon name="info" size={15} />
          <span>
            Los indicadores incluyen <strong>{stats.samples} registro(s) de ejemplo</strong> precargados en el mapa.
            {allowedTabs.includes('map') && !isMapReadOnly(session.role) && ' Puedes eliminarlos desde el registro del mapa.'}
          </span>
        </div>
      )}

      {/* ── Indicadores ── */}
      <section className={styles.kpis}>
        <Kpi icon="pin" label="Residuos mapeados" value={stats.total} format={v => Math.round(v).toString()}
          foot={stats.samples > 0 ? `${stats.total - stats.samples} de monitoreo · ${stats.samples} de ejemplo` : 'Registros en el mapa'}
          tone="blue" delay={0} />
        <Kpi icon="alert" label="Urgencia alta" value={stats.byUrgency.Alta} format={v => Math.round(v).toString()}
          foot={`${stats.byUrgency.Media} media · ${stats.byUrgency.Baja} baja`} tone="red" delay={60}
          bar={stats.total ? stats.byUrgency.Alta / stats.total : 0} />
        <Kpi icon="target" label="Confianza media IA" value={stats.avgConfidence * 100} format={v => `${v.toFixed(0)}%`}
          foot="Promedio de los registros del mapa" tone="cyan" delay={120} bar={stats.avgConfidence} />
        <Kpi icon="gauge" label="Índice de urgencia" value={stats.urgencyIndex} format={v => `${v.toFixed(0)}%`}
          foot={<span>Nivel <b style={{ color: level.color }}>{level.text}</b></span>} tone="amber" delay={180}
          bar={stats.urgencyIndex / 100} barColor={level.color} />
      </section>

      {/* ── Gráficos ── */}
      <section className={styles.grid3}>
        <div className={`${ui.card} ${styles.panel}`}>
          <PanelHead icon="layers" title="Distribución por tipo" meta={`${stats.total} registros`} />
          {stats.total === 0 ? <Empty text="Sin registros en el mapa." /> : (
            <div className={styles.donutWrap}>
              <Donut data={WASTE_CATEGORIES.map(c => ({ label: c.name, value: stats.byCategory[c.name] ?? 0, color: c.color }))} />
              <ul className={styles.legend}>
                {WASTE_CATEGORIES.map(c => {
                  const v = stats.byCategory[c.name] ?? 0
                  return (
                    <li key={c.name} className={v === 0 ? styles.legendMuted : ''}>
                      <span className={styles.legendDot} style={{ background: c.color }} />
                      <span>{c.name}</span>
                      <span className={styles.legendVal}>{v}</span>
                      <span className={styles.legendPct}>{stats.total ? Math.round((v / stats.total) * 100) : 0}%</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>

        <div className={`${ui.card} ${styles.panel}`}>
          <PanelHead icon="activity" title="Niveles de urgencia" meta="Por registro" />
          {stats.total === 0 ? <Empty text="Sin registros en el mapa." /> : (
            <div className={styles.bars}>
              {URGENCY_LEVELS.map((u, i) => (
                <Bar key={u} label={u} value={stats.byUrgency[u]} max={stats.total} color={URGENCY_COLORS[u]} delay={i * 90} />
              ))}
              <p className={styles.barsNote}>
                Urgencia asignada por confianza: Alta &gt; 60 %, Media &gt; 35 %, Baja el resto (o manual).
              </p>
            </div>
          )}
        </div>

        <div className={`${ui.card} ${styles.panel}`}>
          <PanelHead icon="crosshair" title="Zonas críticas" meta="Urgencia alta" />
          {critical.length === 0 ? <Empty text="No hay zonas de urgencia alta." /> : (
            <ul className={styles.critList}>
              {critical.map(m => (
                <li key={m.id}>
                  <button className={styles.critItem} onClick={() => onFocusMarker(m)} disabled={!allowedTabs.includes('map')}>
                    <span className={styles.critPulse}><i /></span>
                    <span className={styles.critInfo}>
                      <span className={styles.critTitle}>
                        {m.category} · {(m.confidence * 100).toFixed(0)}%
                        {m.isSample && <span className={styles.sampleTag}>ejemplo</span>}
                      </span>
                      <span className={styles.critCoords}>{m.lat.toFixed(5)}, {m.lng.toFixed(5)}</span>
                    </span>
                    <Icon name="chevronRight" size={16} className={styles.critGo} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* ── Sesión y sistema ── */}
      <section className={styles.grid2}>
        <div className={`${ui.card} ${styles.panel}`}>
          <PanelHead icon="clock" title="Actividad de esta sesión" meta="Se reinicia al recargar" />
          <div className={styles.miniStats}>
            <MiniStat label="Imágenes analizadas" value={runs.length.toString()} />
            <MiniStat label="Residuos detectados" value={imgDetections.toString()} />
            <MiniStat label="Inferencia media" value={runs.length ? `${avgMs.toFixed(0)} ms` : '—'} />
            <MiniStat label="Videos analizados" value={activity.videoRuns.toString()} />
          </div>
          {runs.length === 0 ? (
            <div className={styles.activityEmpty}>
              <Icon name="sparkles" size={18} />
              <span>Aún no hay análisis en esta sesión.</span>
              {allowedTabs.includes('image') && (
                <button className={ui.btnSecondary} onClick={() => onNavigate('image')}>Analizar una imagen</button>
              )}
            </div>
          ) : (
            <div className={styles.spark}>
              <div className={styles.sparkBars}>
                {runs.slice(-16).map((r, i, arr) => {
                  const max = Math.max(1, ...arr.map(x => x.detections))
                  return (
                    <div key={r.at} className={styles.sparkCol} title={`${new Date(r.at).toLocaleTimeString('es-ES')}: ${r.detections} residuo(s), ${r.ms.toFixed(0)} ms`}>
                      <div className={styles.sparkBar} style={{ height: `${Math.max(6, (r.detections / max) * 100)}%`, animationDelay: `${i * 40}ms` }} />
                    </div>
                  )
                })}
              </div>
              <div className={styles.sparkCaption}>Residuos detectados por análisis (últimos {Math.min(16, runs.length)})</div>
            </div>
          )}
        </div>

        <div className={`${ui.card} ${styles.panel}`}>
          <PanelHead icon="cpu" title="Estado del sistema" meta={<SystemBadge ok={modelReady && online} />} />
          <ul className={styles.sysList}>
            <SysRow label="Modelo de detección" value="YOLO11n · TACO" status={modelReady ? 'ok' : modelLoading ? 'busy' : 'idle'}
              statusText={modelReady ? 'Cargado' : modelLoading ? 'Cargando…' : 'Se carga al analizar'} />
            <SysRow label="Clases" value={`${TACO_CLASSES.length} (${TACO_CLASSES.join(', ')})`} />
            <SysRow label="Entrada · Umbrales" value={`${MODEL_INPUT_SIZE} px · conf ${DEFAULT_CONFIDENCE_THRESHOLD} · NMS ${DEFAULT_NMS_THRESHOLD}`} />
            <SysRow label="Motor de inferencia" value="ONNX Runtime Web (WASM, en el navegador)" />
            <SysRow label="Mapa base" value="Esri World Imagery · OpenStreetMap · CARTO (oscuro)" />
            <SysRow label="Conexión" value={online ? 'En línea' : 'Sin conexión'} status={online ? 'ok' : 'warn'}
              statusText={online ? 'OK' : 'Mapas y motor requieren Internet'} />
          </ul>
          {!modelReady && (
            <button className={`${ui.btnSecondary} ${styles.preload}`} onClick={onPreloadModel} disabled={modelLoading}>
              {modelLoading ? <><span className={ui.spinner} /> Cargando modelo…</> : <><Icon name="download" size={15} /> Precargar modelo</>}
            </button>
          )}
        </div>
      </section>

      {/* ── Cómo funciona ── */}
      <section>
        <div className={styles.sectionHead}>
          <span className={ui.eyebrow}>Flujo de trabajo</span>
          <h3 className={styles.sectionTitle}>Cómo funciona VastumTerra</h3>
        </div>
        <div className={styles.steps}>
          <Step n={1} img={`${import.meta.env.BASE_URL}images/dron-mar.webp`} title="Captura" icon="drone"
            text="Fotos o videos de la playa, tomados con celular o dron. Si la foto trae GPS en sus metadatos EXIF, se usa para ubicarla." />
          <Step n={2} img={`${import.meta.env.BASE_URL}images/residuos-playa.webp`} title="Detección" icon="scan"
            text="El modelo YOLO11n entrenado con TACO identifica cartón, vidrio, metal, papel, plástico y otros, directamente en el navegador." />
          <Step n={3} img={`${import.meta.env.BASE_URL}images/satelite-tierra.webp`} title="Mapeo" icon="map"
            text="Cada residuo se georreferencia sobre imagen satelital y se calcula el índice de urgencia para priorizar la limpieza." />
        </div>
        <p className={styles.credits}>
          Fotografías ilustrativas de Unsplash (Aaron Burden, Dustan Woodhouse, NASA, Cole Sears, Mara F).{' '}
          <a href={`${import.meta.env.BASE_URL}images/CREDITOS.md`} target="_blank" rel="noreferrer">Ver créditos</a>
        </p>
      </section>
    </div>
  )
}

/* ─────────────── Piezas ─────────────── */

type Tone = 'blue' | 'red' | 'cyan' | 'amber'

function Kpi({ icon, label, value, format, foot, tone, delay, bar, barColor }: {
  icon: IconName; label: string; value: number; format: (v: number) => string
  foot: React.ReactNode; tone: Tone; delay: number; bar?: number; barColor?: string
}) {
  const v = useCountUp(value)
  return (
    <div className={`${ui.card} ${ui.cardHover} ${styles.kpi} ${styles[`tone_${tone}`]}`} style={{ animationDelay: `${delay}ms` }}>
      <div className={styles.kpiTop}>
        <span className={styles.kpiIcon}><Icon name={icon} size={18} /></span>
        <span className={styles.kpiLabel}>{label}</span>
      </div>
      <div className={styles.kpiValue}>{format(v)}</div>
      {bar !== undefined && (
        <div className={styles.kpiBar}><i style={{ width: `${Math.min(100, bar * 100)}%`, background: barColor }} /></div>
      )}
      <div className={styles.kpiFoot}>{foot}</div>
    </div>
  )
}

function PanelHead({ icon, title, meta }: { icon: IconName; title: string; meta?: React.ReactNode }) {
  return (
    <div className={styles.panelHead}>
      <span className={styles.panelIcon}><Icon name={icon} size={16} /></span>
      <h3 className={styles.panelTitle}>{title}</h3>
      {meta && <span className={styles.panelMeta}>{meta}</span>}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <div className={styles.empty}><Icon name="info" size={16} /> {text}</div>
}

function Donut({ data }: { data: { label: string; value: number; color: string }[] }) {
  const total = data.reduce((a, d) => a + d.value, 0)
  const [shown, setShown] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id) }, [])
  const r = 52
  const c = 2 * Math.PI * r
  let offset = 0
  const top = [...data].sort((a, b) => b.value - a.value)[0]
  return (
    <div className={styles.donut}>
      <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="Distribución por tipo de residuo">
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--panel-3)" strokeWidth="16" />
        {data.filter(d => d.value > 0).map(d => {
          const len = (d.value / total) * c
          const seg = (
            <circle
              key={d.label}
              cx="70" cy="70" r={r}
              fill="none"
              stroke={d.color}
              strokeWidth="16"
              strokeDasharray={`${shown ? Math.max(0, len - 2) : 0} ${c}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
              style={{ transition: 'stroke-dasharray 0.9s cubic-bezier(.2,.8,.2,1)' }}
            >
              <title>{`${d.label}: ${d.value}`}</title>
            </circle>
          )
          offset += len
          return seg
        })}
      </svg>
      <div className={styles.donutCenter}>
        <span className={styles.donutPct}>{total ? Math.round((top.value / total) * 100) : 0}%</span>
        <span className={styles.donutLbl}>{top.label}</span>
      </div>
    </div>
  )
}

function Bar({ label, value, max, color, delay }: { label: string; value: number; max: number; color: string; delay: number }) {
  const [shown, setShown] = useState(false)
  useEffect(() => { const id = window.setTimeout(() => setShown(true), 60 + delay); return () => window.clearTimeout(id) }, [delay])
  const pct = max ? (value / max) * 100 : 0
  return (
    <div className={styles.barRow}>
      <div className={styles.barTop}>
        <span className={styles.barLabel}><span className={styles.legendDot} style={{ background: color }} />{label}</span>
        <span className={styles.barVal}>{value} <small>· {pct.toFixed(0)}%</small></span>
      </div>
      <div className={styles.barTrack}>
        <i style={{ width: shown ? `${pct}%` : 0, background: `linear-gradient(90deg, ${color}aa, ${color})`, boxShadow: `0 0 14px ${color}66` }} />
      </div>
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.miniStat}>
      <span className={styles.miniValue}>{value}</span>
      <span className={styles.miniLabel}>{label}</span>
    </div>
  )
}

function SysRow({ label, value, status, statusText }: {
  label: string; value: string; status?: 'ok' | 'warn' | 'idle' | 'busy'; statusText?: string
}) {
  return (
    <li className={styles.sysRow}>
      <span className={styles.sysLabel}>{label}</span>
      <span className={styles.sysValue}>{value}</span>
      {status && (
        <span className={`${styles.sysStatus} ${styles[`sys_${status}`]}`}>
          <span className={styles.sysDot} />{statusText}
        </span>
      )}
    </li>
  )
}

function SystemBadge({ ok }: { ok: boolean }) {
  return (
    <span className={`${styles.sysBadge} ${ok ? styles.sysBadgeOk : ''}`}>
      <span className={styles.sysDot} /> {ok ? 'Operativo' : 'Parcial'}
    </span>
  )
}

function Step({ n, img, title, text, icon }: { n: number; img: string; title: string; text: string; icon: IconName }) {
  return (
    <article className={`${ui.card} ${ui.cardHover} ${styles.step}`}>
      <div className={styles.stepImg} style={{ backgroundImage: `url(${img})` }}>
        <span className={styles.stepNum}>0{n}</span>
      </div>
      <div className={styles.stepBody}>
        <h4 className={styles.stepTitle}><Icon name={icon} size={16} /> {title}</h4>
        <p className={styles.stepText}>{text}</p>
      </div>
    </article>
  )
}
