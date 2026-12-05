// Resize an HTMLImageElement to target dimensions on a canvas and return a data URL.
export function resizeImage(
  img: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  canvas.getContext('2d')!.drawImage(img, 0, 0, targetWidth, targetHeight)
  return canvas.toDataURL()
}
