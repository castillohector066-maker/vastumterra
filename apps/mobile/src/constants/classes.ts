export const TACO_CLASSES: string[] = [
  'Cardboard',
  'Glass',
  'Metal',
  'Other',
  'Paper',
  'Plastic',
]

export const MODEL_PATH = '/models/yolo11n-taco.onnx'
export const MODEL_INPUT_SIZE = 640
export const DEFAULT_CONFIDENCE_THRESHOLD = 0.25
export const DEFAULT_NMS_THRESHOLD = 0.45

export function getClassColor(classIdx: number): string {
  const hue = Math.round((classIdx / TACO_CLASSES.length) * 360)
  return `hsl(${hue}, 80%, 60%)`
}
