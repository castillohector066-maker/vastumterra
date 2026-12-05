import { Detection } from '../types/detection'
import { getClassColor } from '../constants/tacoClasses'

export function drawBoundingBoxes(
  canvas: HTMLCanvasElement,
  detections: Detection[],
  imageNaturalWidth: number,
  imageNaturalHeight: number,
): void {
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  if (detections.length === 0) return

  const scaleX = canvas.width / imageNaturalWidth
  const scaleY = canvas.height / imageNaturalHeight

  ctx.font = 'bold 12px monospace'

  for (let i = 0; i < detections.length; i++) {
    const det = detections[i]
    const color = getClassColor(i % 35)

    const x = det.x * scaleX
    const y = det.y * scaleY
    const w = det.width * scaleX
    const h = det.height * scaleY

    // Bounding box
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.strokeRect(x, y, w, h)

    // Label
    const label = `${det.className} ${(det.confidence * 100).toFixed(0)}%`
    const textMetrics = ctx.measureText(label)
    const labelW = textMetrics.width + 8
    const labelH = 18
    const labelY = y > labelH ? y - labelH : y + h

    ctx.fillStyle = color
    ctx.fillRect(x, labelY, labelW, labelH)

    ctx.fillStyle = '#000'
    ctx.fillText(label, x + 4, labelY + 13)
  }
}

export function clearCanvas(canvas: HTMLCanvasElement): void {
  canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height)
}
