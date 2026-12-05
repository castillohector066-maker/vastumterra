import { useEffect, useState } from 'react'
import { loadReports } from '../services/storageService'
import type { BeachReport } from '../types/detection'
import styles from './HomeScreen.module.css'

export function HomeScreen() {
  const [reports, setReports] = useState<BeachReport[]>([])

  useEffect(() => { setReports(loadReports()) }, [])

  const total = reports.length
  const totalDetections = reports.reduce((acc, r) => acc + r.beforeDetections.length, 0)
  const beaches = [...new Set(reports.map(r => r.beachName))]

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>VastumTerra</h1>
        <p className={styles.subtitle}>Monitoreo de residuos en playas</p>
      </header>

      <div className={styles.stats}>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{total}</span>
          <span className={styles.statLabel}>Reportes</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{totalDetections}</span>
          <span className={styles.statLabel}>Residuos detectados</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{beaches.length}</span>
          <span className={styles.statLabel}>Playas</span>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className={styles.empty}>
          <span className={styles.emptyIcon}>🏖️</span>
          <p>No hay reportes aún</p>
          <p className={styles.hint}>Usa el botón <strong>+</strong> para crear tu primer reporte</p>
        </div>
      ) : (
        <div className={styles.recent}>
          <h2 className={styles.sectionTitle}>Reportes recientes</h2>
          {reports.slice(0, 5).map(r => (
            <div key={r.id} className={styles.reportCard}>
              <div className={styles.reportImages}>
                <img src={r.beforeImage} className={styles.thumb} alt="antes" />
                <img src={r.afterImage}  className={styles.thumb} alt="después" />
              </div>
              <div className={styles.reportInfo}>
                <p className={styles.reportBeach}>{r.beachName}</p>
                <p className={styles.reportDate}>{new Date(r.timestamp).toLocaleString()}</p>
                <p className={styles.reportCount}>{r.beforeDetections.length} residuos detectados</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
