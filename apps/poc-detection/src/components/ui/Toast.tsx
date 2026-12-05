import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import styles from './ui.module.css'

export type ToastType = 'info' | 'success' | 'warning' | 'error'

interface ToastItem {
  id: number
  text: string
  type: ToastType
}

const ToastContext = createContext<(text: string, type?: ToastType) => void>(() => {})

const ICONS: Record<ToastType, IconName> = {
  info: 'info',
  success: 'check',
  warning: 'alert',
  error: 'alert',
}

/** Notificaciones breves en la esquina inferior derecha. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setItems(prev => prev.filter(t => t.id !== id))
  }, [])

  const notify = useCallback((text: string, type: ToastType = 'info') => {
    const id = nextId.current++
    setItems(prev => [...prev.slice(-3), { id, text, type }])
    window.setTimeout(() => dismiss(id), 4500)
  }, [dismiss])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className={styles.toastStack} role="status" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className={`${styles.toast} ${styles[`toast_${t.type}`]}`}>
            <span className={styles.toastIcon}><Icon name={ICONS[t.type]} size={16} /></span>
            <span className={styles.toastText}>{t.text}</span>
            <button className={styles.toastClose} onClick={() => dismiss(t.id)} aria-label="Cerrar notificación">
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
