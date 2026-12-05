import { useState, type FormEvent } from 'react'
import {
  getDemoUsers,
  login,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type Session,
} from '../../services/authService'
import { Icon, type IconName } from '../ui/Icon'
import ui from '../ui/ui.module.css'
import styles from './LoginScreen.module.css'

interface LoginScreenProps {
  onLogin: (session: Session) => void
}

const ROLE_ICONS: Record<string, IconName> = {
  administrador: 'shield',
  operador: 'scan',
  colaborador: 'eye',
}

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const demoUsers = getDemoUsers()

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const session = login(username, password)
    if (!session) {
      setError('Usuario o contraseña incorrectos.')
      return
    }
    setError(null)
    setSubmitting(true)
    // Breve transición visual antes de entrar
    window.setTimeout(() => onLogin(session), 350)
  }

  return (
    <div className={styles.page}>
      {/* ── Presentación ── */}
      <section className={styles.showcase}>
        <div className={styles.showcaseInner}>
          <div className={styles.brand}>
            <svg width="38" height="38" viewBox="0 0 34 34" fill="none" aria-hidden="true">
              <rect x="1" y="1" width="32" height="32" rx="9" fill="#2f7bff" fillOpacity="0.18" stroke="#22d3ee" strokeWidth="1.5" />
              <circle cx="17" cy="17" r="8" stroke="#22d3ee" strokeWidth="1.5" />
              <circle cx="17" cy="17" r="3" fill="#22d3ee" />
              <path d="M17 5v4M17 25v4M5 17h4M25 17h4" stroke="#22d3ee" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className={styles.brandName}>VastumTerra</span>
          </div>

          <div className={styles.pitch}>
            <span className={styles.eyebrow}><span className={styles.dot} /> Monitoreo geoespacial de residuos</span>
            <h1 className={styles.headline}>
              Detecta, ubica y prioriza los residuos en las playas.
            </h1>
            <p className={styles.lead}>
              Visión artificial en el navegador y mapas satelitales para el monitoreo de Playa Mata Oscura, Mariato, Veraguas.
            </p>

            <ul className={styles.features}>
              <Feature icon="scan" title="Detección con IA" text="YOLO11n entrenado con TACO · 6 clases" />
              <Feature icon="pin" title="Georreferenciación" text="GPS del EXIF o ubicación en el mapa" />
              <Feature icon="layers" title="Zonas críticas" text="Índice de urgencia y exportación GeoJSON" />
            </ul>
          </div>

        </div>
      </section>

      {/* ── Formulario ── */}
      <section className={styles.formSide}>
        <div className={styles.card}>
          <h2 className={styles.title}>Iniciar sesión</h2>
          <p className={styles.subtitle}>Accede al centro de monitoreo</p>

          <div className={styles.warning} role="note">
            <Icon name="alert" size={16} />
            <span>
              <strong>Inicio de sesión de demostración.</strong> No es autenticación real:
              los usuarios de prueba se guardan en este navegador y no hay servidor.
            </span>
          </div>

          <form className={styles.form} onSubmit={handleSubmit}>
            <label className={styles.label}>
              Usuario
              <span className={styles.inputWrap}>
                <Icon name="user" size={16} className={styles.inputIcon} />
                <input
                  className={styles.input}
                  value={username}
                  onChange={e => { setUsername(e.target.value); setError(null) }}
                  autoComplete="username"
                  placeholder="nombre de usuario"
                  autoFocus
                />
              </span>
            </label>
            <label className={styles.label}>
              Contraseña
              <span className={styles.inputWrap}>
                <Icon name="shield" size={16} className={styles.inputIcon} />
                <input
                  className={styles.input}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError(null) }}
                  autoComplete="current-password"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={() => setShowPassword(s => !s)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  <Icon name="eye" size={16} />
                </button>
              </span>
            </label>
            {error && <div className={styles.error}><Icon name="alert" size={14} /> {error}</div>}
            <button className={`${ui.btnPrimary} ${styles.submit}`} type="submit" disabled={!username || !password || submitting}>
              {submitting ? <><span className={ui.spinner} /> Entrando…</> : <>Iniciar sesión <Icon name="chevronRight" size={16} /></>}
            </button>
          </form>

          <div className={styles.demoUsers}>
            <p className={styles.demoTitle}>Usuarios de prueba · clic para rellenar</p>
            {demoUsers.map(u => (
              <button
                key={u.username}
                type="button"
                className={`${styles.demoUser} ${username === u.username ? styles.demoUserOn : ''}`}
                onClick={() => { setUsername(u.username); setPassword(u.password); setError(null) }}
              >
                <span className={styles.demoIcon}><Icon name={ROLE_ICONS[u.role] ?? 'user'} size={16} /></span>
                <span className={styles.demoText}>
                  <span className={styles.demoRow}>
                    <span className={styles.demoRole}>{ROLE_LABELS[u.role]}</span>
                    <span className={styles.demoCreds}>{u.username} / {u.password}</span>
                  </span>
                  <span className={styles.demoDesc}>{ROLE_DESCRIPTIONS[u.role]}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

function Feature({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <li className={styles.feature}>
      <span className={styles.featureIcon}><Icon name={icon} size={18} /></span>
      <span>
        <span className={styles.featureTitle}>{title}</span>
        <span className={styles.featureText}>{text}</span>
      </span>
    </li>
  )
}
