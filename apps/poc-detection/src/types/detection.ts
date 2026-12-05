export interface Detection {
  className: string
  confidence: number
  x: number
  y: number
  width: number
  height: number
}

export interface BoundingBox {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface ModelResult {
  detections: Detection[]
  inferenceTime: number
}

export interface DetectionConfig {
  confidenceThreshold: number
  nmsThreshold: number
}

// ── Video analysis types ──────────────────────────────────────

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
