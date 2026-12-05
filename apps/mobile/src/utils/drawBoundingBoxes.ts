import type { Detection } from '../types/detection'
import { getClassColor } from '../constants/classes'

export function drawDetections(
  canvas: HTMLCanvasElement,
  detections: Detection[],
  naturalW: number,
  naturalH: number,
): void {
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const sx = canvas.width / naturalW
  const sy = canvas.height / naturalH
  ctx.font = 'bold 13px monospace'
  detections.forEach((det, i) => {
    const color = getClassColor(i % 6)
    const x = det.x * sx, y = det.y * sy, w = det.width * sx, h = det.height * sy
    ctx.strokeStyle = color; ctx.lineWidth = 2.5
    ctx.strokeRect(x, y, w, h)
    const label = `${det.className} ${(det.confidence * 100).toFixed(0)}%`
    const tw = ctx.measureText(label).width
    const lh = 18, ly = y > lh ? y - lh : y + h
    ctx.fillStyle = color; ctx.fillRect(x, ly, tw + 8, lh)
    ctx.fillStyle = '#000'; ctx.fillText(label, x + 4, ly + 13)
  })
}
