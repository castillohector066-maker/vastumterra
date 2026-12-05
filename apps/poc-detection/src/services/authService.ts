/**
 * Inicio de sesión de DEMOSTRACIÓN (RF01, RF02, RF21).
 *
 * NO es autenticación real: los usuarios de prueba y sus contraseñas se guardan
 * en texto plano en el localStorage del navegador y la sesión vive en sessionStorage.
 * Cualquiera con acceso al navegador puede leerlos o modificarlos. Sirve solo para
 * mostrar el control de acceso por roles en el prototipo; en producción debe
 * reemplazarse por un servidor con contraseñas cifradas y tokens.
 */

export type Role = 'operador' | 'administrador' | 'colaborador'
export type AppMode = 'dashboard' | 'image' | 'video' | 'map'

export interface DemoUser {
  username: string
  password: string
  name: string
  role: Role
}

export interface Session {
  username: string
  name: string
  role: Role
}

export const ROLE_LABELS: Record<Role, string> = {
  operador: 'Operador',
  administrador: 'Administrador',
  colaborador: 'Colaborador',
}

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  operador: 'Realiza monitoreos: analiza fotos y videos y registra residuos en el mapa.',
  administrador: 'Acceso completo a todas las funciones del sistema.',
  colaborador: 'Consulta el mapa y las zonas críticas (solo lectura).',
}

/** Pestañas visibles por rol. */
export const ROLE_TABS: Record<Role, AppMode[]> = {
  administrador: ['dashboard', 'image', 'video', 'map'],
  operador: ['dashboard', 'image', 'video', 'map'],
  colaborador: ['dashboard', 'map'],
}

/** El colaborador solo consulta el mapa; no registra ni elimina residuos. */
export function isMapReadOnly(role: Role): boolean {
  return role === 'colaborador'
}

const USERS_KEY = 'vastumterra.demoUsers'
const SESSION_KEY = 'vastumterra.session'

const SEED_USERS: DemoUser[] = [
  { username: 'admin', password: 'admin123', name: 'Administrador de prueba', role: 'administrador' },
  { username: 'operador', password: 'operador123', name: 'Operador de prueba', role: 'operador' },
  { username: 'colaborador', password: 'colab123', name: 'Colaborador de prueba', role: 'colaborador' },
]

function isValidUser(u: unknown): u is DemoUser {
  if (!u || typeof u !== 'object') return false
  const o = u as Record<string, unknown>
  return typeof o.username === 'string' && typeof o.password === 'string' &&
    typeof o.name === 'string' && typeof o.role === 'string' && o.role in ROLE_LABELS
}

/** Devuelve los usuarios de prueba; los siembra en localStorage la primera vez. */
export function getDemoUsers(): DemoUser[] {
  try {
    const raw = localStorage.getItem(USERS_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isValidUser)) return parsed
    }
  } catch {
    // datos corruptos: se vuelven a sembrar
  }
  localStorage.setItem(USERS_KEY, JSON.stringify(SEED_USERS))
  return SEED_USERS
}

export function login(username: string, password: string): Session | null {
  const user = getDemoUsers().find(
    u => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password,
  )
  if (!user) return null
  const session: Session = { username: user.username, name: user.name, role: user.role }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export function logout(): void {
  sessionStorage.removeItem(SESSION_KEY)
}

export function getSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Session
    // Revalidar contra la lista de usuarios por si cambió el rol o se borró el usuario
    const user = getDemoUsers().find(u => u.username === s.username)
    if (!user) return null
    return { username: user.username, name: user.name, role: user.role }
  } catch {
    return null
  }
}
