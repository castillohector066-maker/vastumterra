import { MODEL_INPUT_SIZE } from '../constants/tacoClasses'

export interface PreprocessResult {
  tensor: Float32Array
  scale: number
  offsetX: number
  offsetY: number
  origWidth: number
  origHeight: number
}

// Letterbox-resize image to MODEL_INPUT_SIZE×MODEL_INPUT_SIZE.
// Fills padding with gray (114, 114, 114) matching YOLO's default.
export function preprocessImage(img: HTMLImageElement): PreprocessResult {
  const origWidth = img.naturalWidth
  const origHeight = img.naturalHeight

  const scale = Math.min(MODEL_INPUT_SIZE / origWidth, MODEL_INPUT_SIZE / origHeight)
  const scaledW = Math.round(origWidth * scale)
  const scaledH = Math.round(origHeight * scale)
  const offsetX = Math.floor((MODEL_INPUT_SIZE - scaledW) / 2)
  const offsetY = Math.floor((MODEL_INPUT_SIZE - scaledH) / 2)

  const canvas = document.createElement('canvas')
  canvas.width = MODEL_INPUT_SIZE
  canvas.height = MODEL_INPUT_SIZE
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = 'rgb(114,114,114)'
  ctx.fillRect(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE)
  ctx.drawImage(img, offsetX, offsetY, scaledW, scaledH)

  const { data } = ctx.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE)
  const pixels = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE

  // RGBA → CHW Float32 normalized to [0, 1]
  const tensor = new Float32Array(3 * pixels)
  for (let i = 0; i < pixels; i++) {
    tensor[i] = data[i * 4] / 255             // R channel
    tensor[pixels + i] = data[i * 4 + 1] / 255  // G channel
    tensor[2 * pixels + i] = data[i * 4 + 2] / 255 // B channel
  }

  return { tensor, scale, offsetX, offsetY, origWidth, origHeight }
}

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo cargar la imagen'))
    img.src = url
  })
}
