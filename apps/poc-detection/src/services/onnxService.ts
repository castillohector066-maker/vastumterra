import * as ort from 'onnxruntime-web/wasm'
import { preprocessImage } from './imageProcessingService'
import { applyNMS } from '../utils/nms'
import {
  ACTIVE_CLASSES,
  MODEL_INPUT_SIZE,
  MODEL_PATH,
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_NMS_THRESHOLD,
} from '../constants/tacoClasses'
import type { Detection, ModelResult, VideoDetection } from '../types/detection'

let session: ort.InferenceSession | null = null

// CDN para los archivos runtime internos de ort (.wasm + .mjs).
// Evita que Vite intercepte los dynamic imports de onnxruntime-web.
// El modelo .onnx sigue cargándose desde /models/ (local).
ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.26.0/dist/'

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
  if (!session) throw new Error('Modelo no cargado. Llama a loadModel() primero.')

  const { tensor, scale, offsetX, offsetY } = preprocessImage(img)

  const inputTensor = new ort.Tensor('float32', tensor, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE])

  const startTime = performance.now()
  const outputs = await session.run({ images: inputTensor })
  const inferenceTime = performance.now() - startTime

  const outputTensor = outputs['output0']
  const outputData = outputTensor.data as Float32Array
  const numAnchors = outputTensor.dims[2] as number
  // Auto-detect number of classes from model output shape: [1, 4+numClasses, 8400]
  const numClasses = (outputTensor.dims[1] as number) - 4

  const rawBoxes: Array<{
    x1: number; y1: number; x2: number; y2: number
    confidence: number; classIdx: number
  }> = []

  for (let i = 0; i < numAnchors; i++) {
    let maxScore = 0
    let maxClassIdx = 0

    for (let c = 0; c < numClasses; c++) {
      const score = outputData[(4 + c) * numAnchors + i]
      if (score > maxScore) {
        maxScore = score
        maxClassIdx = c
      }
    }

    if (maxScore >= confidenceThreshold) {
      const cx = outputData[0 * numAnchors + i]
      const cy = outputData[1 * numAnchors + i]
      const w = outputData[2 * numAnchors + i]
      const h = outputData[3 * numAnchors + i]

      rawBoxes.push({
        x1: cx - w / 2,
        y1: cy - h / 2,
        x2: cx + w / 2,
        y2: cy + h / 2,
        confidence: maxScore,
        classIdx: maxClassIdx,
      })
    }
  }

  const afterNMS = applyNMS(rawBoxes, nmsThreshold)

  const detections: Detection[] = afterNMS.map((box) => ({
    className: ACTIVE_CLASSES[box.classIdx] ?? `Class ${box.classIdx}`,
    confidence: box.confidence,
    x: Math.max(0, (box.x1 - offsetX) / scale),
    y: Math.max(0, (box.y1 - offsetY) / scale),
    width: (box.x2 - box.x1) / scale,
    height: (box.y2 - box.y1) / scale,
  }))

  return { detections, inferenceTime }
}

// ── Video frame inference ─────────────────────────────────────

let _videoCanvas: HTMLCanvasElement | null = null

export async function runVideoFrame(
  video: HTMLVideoElement,
  confidenceThreshold = DEFAULT_CONFIDENCE_THRESHOLD,
  nmsThreshold = DEFAULT_NMS_THRESHOLD,
): Promise<{ detections: VideoDetection[]; inferenceMs: number }> {
  if (!session) throw new Error('Modelo no cargado. Llama a loadModel() primero.')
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
    if (maxScore >= confidenceThreshold) {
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
    className:  ACTIVE_CLASSES[b.classIdx] ?? `Class ${b.classIdx}`,
    confidence: b.confidence,
  }))

  return { detections, inferenceMs }
}
