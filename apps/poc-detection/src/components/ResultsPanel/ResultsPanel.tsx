import { Detection } from '../../types/detection'
import { getClassColor } from '../../constants/tacoClasses'
import styles from './ResultsPanel.module.css'

interface Props {
  detections: Detection[]
  inferenceTime: number | null
  isAnalyzing: boolean
}

export function ResultsPanel({ detections, inferenceTime, isAnalyzing }: Props) {
  if (isAnalyzing) {
    return (
      <div className={styles.panel}>
        <div className={styles.spinnerWrap}>
          <div className={styles.spinner} />
          <p className={styles.statusText}>Ejecutando inferencia…</p>
          <div className={styles.skeleton} />
          <div className={styles.skeleton} style={{ width: '70%' }} />
        </div>
      </div>
    )
  }

  if (inferenceTime === null) return null

  const counts = new Map<string, number>()
  for (const det of detections) {
    counts.set(det.className, (counts.get(det.className) ?? 0) + 1)
  }
  const sortedClasses = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const avgConf = detections.length ? detections.reduce((a, d) => a + d.confidence, 0) / detections.length : 0

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h2 className={styles.title}>Resultados</h2>
        <span className={styles.time} title="Tiempo de inferencia">{inferenceTime.toFixed(0)} ms</span>
      </div>

      {detections.length === 0 ? (
        <p className={styles.empty}>No se detectaron residuos con el umbral actual.</p>
      ) : (
        <>
          <div className={styles.totals}>
            <div className={styles.total}>
              <span className={styles.totalLabel}>Total detectado</span>
              <span className={styles.totalCount}>{detections.length}</span>
            </div>
            <div className={styles.total}>
              <span className={styles.totalLabel}>Confianza media</span>
              <span className={styles.totalCount}>{(avgConf * 100).toFixed(0)}%</span>
            </div>
          </div>

          <div className={styles.classList}>
            {sortedClasses.map(([name, count], idx) => (
              <div key={name} className={styles.classRow} style={{ animationDelay: `${idx * 50}ms` }}>
                <div className={styles.classTop}>
                  <span
                    className={styles.dot}
                    style={{ background: getClassColor(idx) }}
                  />
                  <span className={styles.className}>{name}</span>
                  <span className={styles.classCount}>{count}</span>
                </div>
                <div className={styles.classBar}>
                  <i style={{ width: `${(count / detections.length) * 100}%`, background: getClassColor(idx) }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
