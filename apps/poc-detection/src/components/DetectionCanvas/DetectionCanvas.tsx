import { useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import { Detection } from '../../types/detection'
import { drawBoundingBoxes, clearCanvas } from '../../utils/drawBoundingBoxes'
import styles from './DetectionCanvas.module.css'

export interface DetectionCanvasHandle {
  clear: () => void
}

interface Props {
  imageUrl: string
  detections: Detection[]
  imageNaturalWidth: number
  imageNaturalHeight: number
}

export const DetectionCanvas = forwardRef<DetectionCanvasHandle, Props>(
  function DetectionCanvas({ imageUrl, detections, imageNaturalWidth, imageNaturalHeight }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const imgRef = useRef<HTMLImageElement>(null)

    useImperativeHandle(ref, () => ({
      clear() {
        if (canvasRef.current) clearCanvas(canvasRef.current)
      },
    }))

    // Sync canvas dimensions to rendered image size, then draw
    useEffect(() => {
      const canvas = canvasRef.current
      const img = imgRef.current
      if (!canvas || !img || detections.length === 0) return

      const resizeAndDraw = () => {
        canvas.width = img.clientWidth
        canvas.height = img.clientHeight
        drawBoundingBoxes(canvas, detections, imageNaturalWidth, imageNaturalHeight)
      }

      resizeAndDraw()

      const ro = new ResizeObserver(resizeAndDraw)
      ro.observe(img)
      return () => ro.disconnect()
    }, [detections, imageNaturalWidth, imageNaturalHeight])

    // Clear canvas when image changes
    useEffect(() => {
      if (canvasRef.current) clearCanvas(canvasRef.current)
    }, [imageUrl])

    return (
      <div className={styles.wrapper}>
        <img
          ref={imgRef}
          src={imageUrl}
          alt="Imagen analizada"
          className={styles.image}
          draggable={false}
        />
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>
    )
  },
)
