import { COCO_CLASSES } from './cocoClasses'
export { COCO_CLASSES }

// Clases reales del dataset TACO de Roboflow (6 supercategorías)
export const TACO_CLASSES: string[] = [
  'Cardboard', // 0
  'Glass',     // 1
  'Metal',     // 2
  'Other',     // 3
  'Paper',     // 4
  'Plastic',   // 5
]

// ── Cambia aquí para alternar entre modelos ───────────────────────────────────
// COCO_CLASSES → yolo11n.onnx        (genérico, 80 clases)
// TACO_CLASSES → yolo11n-taco.onnx   (entrenado en TACO, 6 clases)
export const ACTIVE_CLASSES: string[] = TACO_CLASSES

export const NUM_CLASSES = ACTIVE_CLASSES.length

// Generate distinct HSL colors per class index
export function getClassColor(classIdx: number): string {
  const hue = Math.round((classIdx / Math.max(NUM_CLASSES, 1)) * 360)
  return `hsl(${hue}, 80%, 60%)`
}

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.25
export const DEFAULT_NMS_THRESHOLD = 0.45
export const MODEL_INPUT_SIZE = 640

export const MODEL_PATH = `${import.meta.env.BASE_URL}models/yolo11n-taco.onnx`
