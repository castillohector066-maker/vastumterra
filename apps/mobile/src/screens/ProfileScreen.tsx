import styles from './ProfileScreen.module.css'

export function ProfileScreen() {
  return (
    <div className={styles.screen}>
      <div className={styles.avatar}>🌊</div>
      <h2 className={styles.name}>Investigador</h2>
      <p className={styles.org}>VastumTerra — Panama</p>

      <div className={styles.section}>
        <div className={styles.item}>
          <span>Versión</span>
          <span className={styles.value}>0.1.0</span>
        </div>
        <div className={styles.item}>
          <span>Modo</span>
          <span className={styles.value}>Offline</span>
        </div>
        <div className={styles.item}>
          <span>Modelo IA</span>
          <span className={styles.value}>YOLO11n ONNX</span>
        </div>
      </div>
    </div>
  )
}
