import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { BEACHES } from '../constants/beaches'
import type { Beach } from '../constants/beaches'
import styles from './MapScreen.module.css'

export function MapScreen() {
  const mapRef = useRef<HTMLDivElement>(null)
  const leafletMap = useRef<L.Map | null>(null)
  const [selected, setSelected] = useState<Beach>(BEACHES[0])

  useEffect(() => {
    if (!mapRef.current || leafletMap.current) return

    const map = L.map(mapRef.current, {
      center: [selected.lat, selected.lng],
      zoom: selected.zoom,
      zoomControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map)

    BEACHES.forEach(beach => {
      const icon = L.divIcon({
        className: '',
        html: `<div style="
          background:${beach.available ? '#4ade80' : '#555'};
          color:${beach.available ? '#000' : '#999'};
          padding:6px 10px;
          border-radius:20px;
          font-size:12px;
          font-weight:700;
          white-space:nowrap;
          box-shadow:0 2px 8px rgba(0,0,0,0.5);
          border:2px solid ${beach.available ? '#22c55e' : '#444'};
        ">${beach.name}</div>`,
        iconAnchor: [0, 0],
      })
      L.marker([beach.lat, beach.lng], { icon }).addTo(map)
    })

    leafletMap.current = map
    return () => { map.remove(); leafletMap.current = null }
  }, [])

  function flyTo(beach: Beach) {
    setSelected(beach)
    leafletMap.current?.flyTo([beach.lat, beach.lng], beach.zoom, { duration: 1.2 })
  }

  return (
    <div className={styles.screen}>
      <div className={styles.selector}>
        {BEACHES.map(beach => (
          <button
            key={beach.id}
            className={`${styles.beachBtn} ${selected.id === beach.id ? styles.beachBtnActive : ''} ${!beach.available ? styles.beachBtnDisabled : ''}`}
            onClick={() => beach.available && flyTo(beach)}
          >
            {beach.name}
            {!beach.available && <span className={styles.soon}> · Pronto</span>}
          </button>
        ))}
      </div>

      <div ref={mapRef} className={styles.map} />

      <div className={styles.info}>
        <span className={styles.infoLabel}>📍 {selected.name}</span>
        <span className={styles.infoCoords}>
          {selected.lat.toFixed(4)}, {selected.lng.toFixed(4)}
        </span>
      </div>
    </div>
  )
}
