import { useState } from 'react'
import { HomeScreen } from './screens/HomeScreen'
import { MapScreen } from './screens/MapScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { ProfileScreen } from './screens/ProfileScreen'
import { ReportFormScreen } from './screens/ReportFormScreen'
import { VideoScanScreen } from './screens/VideoScanScreen'
import styles from './App.module.css'

type Tab = 'home' | 'map' | 'video' | 'reports' | 'profile'

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [showReport, setShowReport] = useState(false)

  return (
    <div className={styles.app}>
      <div className={styles.screen}>
        {tab === 'home'    && <HomeScreen />}
        {tab === 'map'     && <MapScreen />}
        {tab === 'video'   && <VideoScanScreen />}
        {tab === 'reports' && <HistoryScreen />}
        {tab === 'profile' && <ProfileScreen />}
      </div>

      {showReport && <ReportFormScreen onClose={() => setShowReport(false)} />}

      <nav className={styles.nav}>
        <button className={`${styles.navBtn} ${tab === 'home' ? styles.active : ''}`} onClick={() => setTab('home')}>
          <span className={styles.navIcon}>🏠</span>
          <span>Inicio</span>
        </button>
        <button className={`${styles.navBtn} ${tab === 'map' ? styles.active : ''}`} onClick={() => setTab('map')}>
          <span className={styles.navIcon}>🗺️</span>
          <span>Mapa</span>
        </button>
        <button className={`${styles.navBtn} ${tab === 'video' ? styles.active : ''}`} onClick={() => setTab('video')}>
          <span className={styles.navIcon}>🎬</span>
          <span>Video</span>
        </button>
        <button className={styles.navBtnCenter} onClick={() => setShowReport(true)}>
          <span className={styles.navBtnCenterInner}>+</span>
        </button>
        <button className={`${styles.navBtn} ${tab === 'reports' ? styles.active : ''}`} onClick={() => setTab('reports')}>
          <span className={styles.navIcon}>📋</span>
          <span>Reportes</span>
        </button>
        <button className={`${styles.navBtn} ${tab === 'profile' ? styles.active : ''}`} onClick={() => setTab('profile')}>
          <span className={styles.navIcon}>👤</span>
          <span>Perfil</span>
        </button>
      </nav>
    </div>
  )
}
