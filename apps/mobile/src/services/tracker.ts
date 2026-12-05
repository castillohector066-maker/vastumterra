import type { BoundingBox, VideoDetection, VideoTrack } from '../types/detection'

const MAX_AGE    = 10
const MIN_HITS   = 2
const IOU_THRESH = 0.20

let _nextId = 1

export class IoUTracker {
  private tracks: VideoTrack[] = []

  update(dets: VideoDetection[]): VideoTrack[] {
    const usedDets = new Set<number>()
    const usedTrks = new Set<number>()

    for (let ti = 0; ti < this.tracks.length; ti++) {
      const trk = this.tracks[ti]
      let bestScore = IOU_THRESH
      let bestDi    = -1

      for (let di = 0; di < dets.length; di++) {
        if (usedDets.has(di) || dets[di].classId !== trk.classId) continue
        const score = iou(trk.bbox, dets[di].bbox)
        if (score > bestScore) { bestScore = score; bestDi = di }
      }

      if (bestDi >= 0) {
        const d  = dets[bestDi]
        const cx = (d.bbox.x1 + d.bbox.x2) / 2
        const cy = (d.bbox.y1 + d.bbox.y2) / 2
        this.tracks[ti] = {
          ...trk,
          bbox:       d.bbox,
          confidence: d.confidence,
          age:        0,
          hits:       trk.hits + 1,
          trail:      [...trk.trail.slice(-20), [cx, cy]],
        }
        usedDets.add(bestDi)
        usedTrks.add(ti)
      }
    }

    for (let di = 0; di < dets.length; di++) {
      if (usedDets.has(di)) continue
      const d  = dets[di]
      const cx = (d.bbox.x1 + d.bbox.x2) / 2
      const cy = (d.bbox.y1 + d.bbox.y2) / 2
      this.tracks.push({
        id:         _nextId++,
        bbox:       d.bbox,
        classId:    d.classId,
        className:  d.className,
        confidence: d.confidence,
        age:        0,
        hits:       1,
        trail:      [[cx, cy]],
      })
    }

    for (let ti = 0; ti < this.tracks.length; ti++) {
      if (!usedTrks.has(ti)) this.tracks[ti].age++
    }
    this.tracks = this.tracks.filter(t => t.age <= MAX_AGE)

    return this.tracks.filter(t => t.hits >= MIN_HITS)
  }

  reset() {
    this.tracks = []
    _nextId = 1
  }
}

function iou(a: BoundingBox, b: BoundingBox): number {
  const ix1 = Math.max(a.x1, b.x1), iy1 = Math.max(a.y1, b.y1)
  const ix2 = Math.min(a.x2, b.x2), iy2 = Math.min(a.y2, b.y2)
  if (ix2 <= ix1 || iy2 <= iy1) return 0
  const inter = (ix2 - ix1) * (iy2 - iy1)
  return inter / ((a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter)
}
