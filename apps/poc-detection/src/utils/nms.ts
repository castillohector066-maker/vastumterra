interface RawBox {
  x1: number
  y1: number
  x2: number
  y2: number
  confidence: number
  classIdx: number
}

function iou(a: RawBox, b: RawBox): number {
  const ix1 = Math.max(a.x1, b.x1)
  const iy1 = Math.max(a.y1, b.y1)
  const ix2 = Math.min(a.x2, b.x2)
  const iy2 = Math.min(a.y2, b.y2)

  const interArea = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1)
  if (interArea === 0) return 0

  const aArea = (a.x2 - a.x1) * (a.y2 - a.y1)
  const bArea = (b.x2 - b.x1) * (b.y2 - b.y1)
  return interArea / (aArea + bArea - interArea + 1e-6)
}

// Per-class non-maximum suppression
export function applyNMS<T extends RawBox>(boxes: T[], threshold: number): T[] {
  const sorted = [...boxes].sort((a, b) => b.confidence - a.confidence)
  const suppressed = new Uint8Array(sorted.length)
  const kept: T[] = []

  for (let i = 0; i < sorted.length; i++) {
    if (suppressed[i]) continue
    kept.push(sorted[i])
    for (let j = i + 1; j < sorted.length; j++) {
      if (suppressed[j]) continue
      if (sorted[i].classIdx === sorted[j].classIdx && iou(sorted[i], sorted[j]) > threshold) {
        suppressed[j] = 1
      }
    }
  }

  return kept
}
