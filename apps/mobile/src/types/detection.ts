export interface Detection {
  className: string
  confidence: number
  x: number
  y: number
  width: number
  height: number
}

// ── Video analysis types ──────────────────────────────────────

export interface BoundingBox {
  x1: number; y1: number; x2: number; y2: number  // normalized 0-1
}

export interface VideoDetection {
  bbox:       BoundingBox
  classId:    number
  className:  string
  confidence: number
}

export interface VideoTrack {
  id:         number
  bbox:       BoundingBox
  classId:    number
  className:  string
  confidence: number
  age:        number
  hits:       number
  trail:      [number, number][]
}

export interface ModelResult {
  detections: Detection[]
  inferenceTime: number
}

export interface ScanRecord {
  id: string
  timestamp: string
  imagePath: string
  detections: Detection[]
  inferenceTime: number
  location: GpsLocation | null
}

export interface GpsLocation {
  latitude: number
  longitude: number
  accuracy: number
}

export interface BeachReport {
  id: string
  timestamp: string
  beachId: string
  beachName: string
  beforeImage: string
  beforeDetections: Detection[]
  beforeInferenceTime: number
  beforeLocation: GpsLocation
  afterImage: string
  afterLocation: GpsLocation
  notes: string
}
