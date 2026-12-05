import { useRef, useState, DragEvent, ChangeEvent } from 'react'
import heic2any from 'heic2any'
import { Icon } from '../ui/Icon'
import styles from './ImageUploader.module.css'

interface Props {
  onImageSelected: (file: File) => void
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif']
const ACCEPTED_EXTS = ['.jpg', '.jpeg', '.png', '.heic', '.heif']

function getExtension(name: string) {
  return name.slice(name.lastIndexOf('.')).toLowerCase()
}

function isAccepted(file: File) {
  if (ACCEPTED_TYPES.includes(file.type)) return true
  // Bluetooth transfers on Windows often send empty MIME type — fall back to extension
  if (!file.type) return ACCEPTED_EXTS.includes(getExtension(file.name))
  return false
}

function isHeic(file: File) {
  return file.type === 'image/heic' || file.type === 'image/heif' ||
    ['.heic', '.heif'].includes(getExtension(file.name))
}

export function ImageUploader({ onImageSelected }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [converting, setConverting] = useState(false)

  async function handleFile(file: File) {
    if (!isAccepted(file)) {
      alert('Formato no soportado. Usa JPG, PNG o HEIC.')
      return
    }

    if (isHeic(file)) {
      setConverting(true)
      try {
        const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 }) as Blob
        const converted = new File([blob], file.name.replace(/\.heic?$/i, '.jpg'), { type: 'image/jpeg' })
        onImageSelected(converted)
      } catch {
        alert('No se pudo convertir el archivo HEIC. Intenta exportarlo como JPG desde tu celular.')
      } finally {
        setConverting(false)
      }
      return
    }

    onImageSelected(file)
  }

  function onDragOver(e: DragEvent) {
    e.preventDefault()
    setIsDragging(true)
  }

  function onDragLeave() {
    setIsDragging(false)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleFile(file)
  }

  return (
    <div
      className={`${styles.zone} ${isDragging ? styles.dragging : ''}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={() => !converting && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && !converting && inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.heic,.heif"
        onChange={onChange}
        style={{ display: 'none' }}
      />
      <div className={styles.iconWrap}>
        <span className={styles.iconRing} />
        {converting ? <span className={styles.spinner} /> : <Icon name="upload" size={28} />}
      </div>
      <p className={styles.primary}>
        {converting ? 'Convirtiendo HEIC...' : 'Arrastra una imagen o haz clic aquí'}
      </p>
      <p className={styles.secondary}>Sube una foto de la playa para detectar residuos con IA. La imagen se procesa en tu navegador.</p>
      <div className={styles.formats}>
        <span className={styles.formatTag}>JPG</span>
        <span className={styles.formatTag}>PNG</span>
        <span className={styles.formatTag}>HEIC</span>
      </div>
    </div>
  )
}
