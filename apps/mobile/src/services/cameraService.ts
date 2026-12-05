export interface CapturedPhoto {
  dataUrl: string
  width: number
  height: number
}

// On Android WebView, <input capture="environment"> opens the native camera.
// On desktop browser, opens file picker.
export function takePhoto(): Promise<CapturedPhoto> {
  return pickFile('environment')
}

export function pickFromGallery(): Promise<CapturedPhoto> {
  return pickFile(undefined)
}

function pickFile(capture?: 'environment' | 'user'): Promise<CapturedPhoto> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    if (capture) input.setAttribute('capture', capture)
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return reject(new Error('No se seleccionó imagen'))
      const dataUrl = await fileToDataUrl(file)
      resolve(await loadDimensions(dataUrl))
    }
    input.click()
  })
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function loadDimensions(dataUrl: string): Promise<CapturedPhoto> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = reject
    img.src = dataUrl
  })
}
