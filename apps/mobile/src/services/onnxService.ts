import * as ort from 'onnxruntime-web/wasm'
import {
  TACO_CLASSES,
  MODEL_PATH,
  MODEL_INPUT_SIZE,
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_NMS_THRESHOLD,
} from '../constants/classes'
import type { Detection, ModelResult, VideoDetection } from '../types/detection'
import { applyNMS } from '../utils/nms'

ort.env.wasm.wasmPaths = '/'
ort.env.wasm.numThreads = 1

let session: ort.InferenceSession | null = null

export async function loadModel(): Promise<void> {
  session = await ort.InferenceSession.create(MODEL_PATH, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  })
}

export function isModelLoaded(): boolean {
  return session !== null
}

export async function runInference(
  img: HTMLImageElement,
  confidenceThreshold = DEFAULT_CONFIDENCE_THRESHOLD,
  nmsThreshold = DEFAULT_NMS_THRESHOLD,
): Promise<ModelResult> {
  if (!session) throw new Error('Modelo no cargado')

  const { tensor, scale, offsetX, offsetY } = preprocessImage(img)
  const inputTensor = new ort.Tensor('float32', tensor, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE])

  const t0 = performance.now()
  const outputs = await session.run({ images: inputTensor })
  const inferenceTime = performance.now() - t0

  const outputData = outputs['output0'].data as Float32Array
  const numAnchors = outputs['output0'].dims[2] as number
  const numClasses = (outputs['output0'].dims[1] as number) - 4

  const rawBoxes: Array<{
    x1: number; y1: number; x2: number; y2: number
    confidence: number; classIdx: number
  }> = []

  for (let i = 0; i < numAnchors; i++) {
    let maxScore = 0, maxClassIdx = 0
    for (let c = 0; c < numClasses; c++) {
      const score = outputData[(4 + c) * numAnchors + i]
      if (score > maxScore) { maxScore = score; maxClassIdx = c }
    }
    if (maxScore >= confidenceThreshold) {
      const cx = outputData[0 * numAnchors + i]
      const cy = outputData[1 * numAnchors + i]
      const w  = outputData[2 * numAnchors + i]
      const h  = outputData[3 * numAnchors + i]
      rawBoxes.push({ x1: cx - w/2, y1: cy - h/2, x2: cx + w/2, y2: cy + h/2, confidence: maxScore, classIdx: maxClassIdx })
    }
  }

  const detections: Detection[] = applyNMS(rawBoxes, nmsThreshold).map(b => ({
    className: TACO_CLASSES[b.classIdx] ?? `Class ${b.classIdx}`,
    confidence: b.confidence,
    x: Math.max(0, (b.x1 - offsetX) / scale),
    y: Math.max(0, (b.y1 - offsetY) / scale),
    width: (b.x2 - b.x1) / scale,
    height: (b.y2 - b.y1) / scale,
  }))

  return { detections, inferenceTime }
}

// ── Video frame inference ─────────────────────────────────────

let _videoCanvas: HTMLCanvasElement | null = null

export async function runVideoFrame(
  video: HTMLVideoElement,
  confThreshold = DEFAULT_CONFIDENCE_THRESHOLD,
  nmsThreshold  = DEFAULT_NMS_THRESHOLD,
): Promise<{ detections: VideoDetection[]; inferenceMs: number }> {
  if (!session) throw new Error('Modelo no cargado')
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh) return { detections: [], inferenceMs: 0 }

  if (!_videoCanvas) {
    _videoCanvas = document.createElement('canvas')
    _videoCanvas.width = _videoCanvas.height = MODEL_INPUT_SIZE
  }
  const ctx = _videoCanvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = 'rgb(114,114,114)'
  ctx.fillRect(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE)

  const scale   = Math.min(MODEL_INPUT_SIZE / vw, MODEL_INPUT_SIZE / vh)
  const scaledW = Math.round(vw * scale)
  const scaledH = Math.round(vh * scale)
  const offsetX = Math.floor((MODEL_INPUT_SIZE - scaledW) / 2)
  const offsetY = Math.floor((MODEL_INPUT_SIZE - scaledH) / 2)
  ctx.drawImage(video, offsetX, offsetY, scaledW, scaledH)

  const { data } = ctx.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE)
  const pixels = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE
  const tensor = new Float32Array(3 * pixels)
  for (let i = 0; i < pixels; i++) {
    tensor[i]              = data[i * 4]     / 255
    tensor[pixels + i]     = data[i * 4 + 1] / 255
    tensor[2 * pixels + i] = data[i * 4 + 2] / 255
  }

  const inputTensor = new ort.Tensor('float32', tensor, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE])
  const t0      = performance.now()
  const outputs = await session.run({ images: inputTensor })
  const inferenceMs = performance.now() - t0

  const outputData  = outputs['output0'].data as Float32Array
  const numAnchors  = outputs['output0'].dims[2] as number
  const numClasses  = (outputs['output0'].dims[1] as number) - 4

  const rawBoxes: Array<{
    x1: number; y1: number; x2: number; y2: number
    confidence: number; classIdx: number
  }> = []

  for (let i = 0; i < numAnchors; i++) {
    let maxScore = 0, maxClassIdx = 0
    for (let c = 0; c < numClasses; c++) {
      const score = outputData[(4 + c) * numAnchors + i]
      if (score > maxScore) { maxScore = score; maxClassIdx = c }
    }
    if (maxScore >= confThreshold) {
      const cx = outputData[0 * numAnchors + i]
      const cy = outputData[1 * numAnchors + i]
      const w  = outputData[2 * numAnchors + i]
      const h  = outputData[3 * numAnchors + i]
      rawBoxes.push({ x1: cx - w/2, y1: cy - h/2, x2: cx + w/2, y2: cy + h/2,
                      confidence: maxScore, classIdx: maxClassIdx })
    }
  }

  const detections: VideoDetection[] = applyNMS(rawBoxes, nmsThreshold).map(b => ({
    bbox: {
      x1: Math.max(0, Math.min(1, (b.x1 - offsetX) / scaledW)),
      y1: Math.max(0, Math.min(1, (b.y1 - offsetY) / scaledH)),
      x2: Math.max(0, Math.min(1, (b.x2 - offsetX) / scaledW)),
      y2: Math.max(0, Math.min(1, (b.y2 - offsetY) / scaledH)),
    },
    classId:    b.classIdx,
    className:  TACO_CLASSES[b.classIdx] ?? `Class ${b.classIdx}`,
    confidence: b.confidence,
  }))

  return { detections, inferenceMs }
}

// ─────────────────────────────────────────────────────────────

function preprocessImage(img: HTMLImageElement) {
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
  const tensor = new Float32Array(3 * pixels)
  for (let i = 0; i < pixels; i++) {
    tensor[i] = data[i * 4] / 255
    tensor[pixels + i] = data[i * 4 + 1] / 255
    tensor[2 * pixels + i] = data[i * 4 + 2] / 255
  }
  return { tensor, scale, offsetX, offsetY, origWidth, origHeight }
}
