import { useState, useEffect } from 'react'
import { loadRecords, deleteRecord } from '../services/storageService'
import type { ScanRecord } from '../types/detection'
import styles from './HistoryScreen.module.css'

export function HistoryScreen() {
  const [records, setRecords] = useState<ScanRecord[]>([])

  useEffect(() => { setRecords(loadRecords()) }, [])

  function remove(id: string) {
    deleteRecord(id)
    setRecords(loadRecords())
  }

  if (records.length === 0) {
    return (
      <div className={styles.empty}>
        <span className={styles.emptyIcon}>📋</span>
        <p>No hay escaneos guardados</p>
      </div>
    )
  }

  return (
    <div className={styles.screen}>
      <h2 className={styles.title}>Historial</h2>
      <div className={styles.list}>
        {records.map(r => {
          const counts = new Map<string, number>()
          r.detections.forEach(d => counts.set(d.className, (counts.get(d.className) ?? 0) + 1))
          return (
            <div key={r.id} className={styles.card}>
              <img src={r.imagePath} className={styles.thumb} alt="scan" />
              <div className={styles.info}>
                <p className={styles.date}>{new Date(r.timestamp).toLocaleString()}</p>
                <p className={styles.summary}>
                  {r.detections.length} objetos · {r.inferenceTime.toFixed(0)} ms
                </p>
                <p className={styles.classes}>
                  {[...counts.entries()].map(([n,c]) => `${n}: ${c}`).join(' · ')}
                </p>
                {r.location && (
                  <p className={styles.gps}>
                    {r.location.latitude.toFixed(4)}, {r.location.longitude.toFixed(4)}
                  </p>
                )}
              </div>
              <button className={styles.del} onClick={() => remove(r.id)}>✕</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
