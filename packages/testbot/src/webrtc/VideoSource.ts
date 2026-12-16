/**
 * VideoSource - Canvas-drawn animated avatar for bot video feed
 *
 * Draws an animated face on a node-canvas and pumps RGBA→I420 frames
 * to an RTCVideoSource at 30fps.
 */

import { createCanvas, type Canvas, type CanvasRenderingContext2D } from 'canvas'

// @roamhq/wrtc types
interface RTCVideoSource {
  createTrack(): MediaStreamTrack
  onFrame(frame: { width: number; height: number; data: Buffer }): void
}

type RgbaToI420Fn = (rgba: { width: number; height: number; data: Buffer }, i420: { width: number; height: number; data: Buffer }) => void

const WIDTH = 640
const HEIGHT = 480
const FPS = 30

export class VideoSource {
  private canvas: Canvas
  private ctx: CanvasRenderingContext2D
  private videoSource: RTCVideoSource
  private track: MediaStreamTrack
  private interval: ReturnType<typeof setInterval> | null = null
  private frameCount = 0
  private blinkTimer = 0
  private isBlinking = false
  isSpeaking = false
  private mouthOpenAmount = 0
  private avatarColor: string
  private name: string
  private rgbaToI420: RgbaToI420Fn | null

  constructor(wrtcNonstandard: { RTCVideoSource: new () => RTCVideoSource; rgbaToI420?: RgbaToI420Fn }, avatarColor: string, name: string) {
    this.canvas = createCanvas(WIDTH, HEIGHT)
    this.ctx = this.canvas.getContext('2d')
    this.avatarColor = avatarColor
    this.name = name

    this.rgbaToI420 = wrtcNonstandard.rgbaToI420 || null
    this.videoSource = new wrtcNonstandard.RTCVideoSource()
    this.track = this.videoSource.createTrack()
  }

  getTrack(): MediaStreamTrack {
    return this.track
  }

  start(): void {
    if (this.interval) return

    this.interval = setInterval(() => {
      this.drawFrame()
      const rgbaData = this.canvas.toBuffer('raw')
      let i420Data: Buffer
      if (this.rgbaToI420) {
        // Use wrtc's native libyuv conversion (faster)
        const i420Size = WIDTH * HEIGHT * 1.5
        const i420Frame = { width: WIDTH, height: HEIGHT, data: Buffer.alloc(i420Size) }
        this.rgbaToI420({ width: WIDTH, height: HEIGHT, data: rgbaData }, i420Frame)
        i420Data = i420Frame.data
      } else {
        i420Data = rgbaToI420(rgbaData, WIDTH, HEIGHT)
      }
      this.videoSource.onFrame({ width: WIDTH, height: HEIGHT, data: i420Data })
      this.frameCount++
    }, 1000 / FPS)
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval)
      this.interval = null
    }
  }

  private drawFrame(): void {
    const ctx = this.ctx
    const time = this.frameCount / FPS

    // Background gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT)
    gradient.addColorStop(0, '#1a1a2e')
    gradient.addColorStop(1, '#16213e')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, WIDTH, HEIGHT)

    // Subtle animated particles in background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)'
    for (let i = 0; i < 8; i++) {
      const x = ((time * 20 + i * 80) % WIDTH)
      const y = ((time * 10 + i * 60) % HEIGHT)
      ctx.beginPath()
      ctx.arc(x, y, 2, 0, Math.PI * 2)
      ctx.fill()
    }

    // Always on screen: nobody should have to guess whether this is a person.
    ctx.fillStyle = 'white'
    ctx.font = 'bold 24px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('AI HOST', WIDTH / 2, 92)

    const centerX = WIDTH / 2
    const centerY = HEIGHT / 2 - 20

    // Head/face circle
    ctx.beginPath()
    ctx.arc(centerX, centerY, 100, 0, Math.PI * 2)
    ctx.fillStyle = this.avatarColor
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'
    ctx.lineWidth = 3
    ctx.stroke()

    // Blinking logic
    this.blinkTimer += 1 / FPS
    if (!this.isBlinking && this.blinkTimer > 3 + Math.random() * 2) {
      this.isBlinking = true
      this.blinkTimer = 0
    }
    if (this.isBlinking && this.blinkTimer > 0.15) {
      this.isBlinking = false
      this.blinkTimer = 0
    }

    // Eyes
    const eyeY = centerY - 15
    const eyeSpacing = 30
    ctx.fillStyle = 'white'

    if (this.isBlinking) {
      // Closed eyes (horizontal lines)
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(centerX - eyeSpacing - 10, eyeY)
      ctx.lineTo(centerX - eyeSpacing + 10, eyeY)
      ctx.moveTo(centerX + eyeSpacing - 10, eyeY)
      ctx.lineTo(centerX + eyeSpacing + 10, eyeY)
      ctx.stroke()
    } else {
      // Open eyes
      ctx.beginPath()
      ctx.arc(centerX - eyeSpacing, eyeY, 10, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(centerX + eyeSpacing, eyeY, 10, 0, Math.PI * 2)
      ctx.fill()

      // Pupils (slight movement for life-like effect)
      const pupilOffsetX = Math.sin(time * 0.5) * 3
      const pupilOffsetY = Math.cos(time * 0.7) * 2
      ctx.fillStyle = '#1a1a2e'
      ctx.beginPath()
      ctx.arc(centerX - eyeSpacing + pupilOffsetX, eyeY + pupilOffsetY, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(centerX + eyeSpacing + pupilOffsetX, eyeY + pupilOffsetY, 5, 0, Math.PI * 2)
      ctx.fill()
    }

    // Mouth animation
    if (this.isSpeaking) {
      this.mouthOpenAmount = 8 + Math.sin(time * 12) * 6 + Math.random() * 4
    } else {
      this.mouthOpenAmount = Math.max(0, this.mouthOpenAmount - 1)
    }

    const mouthY = centerY + 30
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'
    if (this.mouthOpenAmount > 1) {
      // Open mouth (ellipse)
      ctx.beginPath()
      ctx.ellipse(centerX, mouthY, 20, this.mouthOpenAmount, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      // Closed mouth (smile)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(centerX, mouthY - 5, 20, 0.1 * Math.PI, 0.9 * Math.PI)
      ctx.stroke()
    }

    // Subtle ambient glow at bottom
    const glowGradient = ctx.createRadialGradient(centerX, HEIGHT, 0, centerX, HEIGHT, 200)
    glowGradient.addColorStop(0, `${this.avatarColor}15`)
    glowGradient.addColorStop(1, 'transparent')
    ctx.fillStyle = glowGradient
    ctx.fillRect(0, HEIGHT - 100, WIDTH, 100)
  }
}

/**
 * Convert RGBA buffer to I420 (YUV420 planar) format.
 * I420 layout: Y plane (w*h) + U plane (w/2*h/2) + V plane (w/2*h/2)
 */
function rgbaToI420(rgba: Buffer, width: number, height: number): Buffer {
  const ySize = width * height
  const uvSize = (width / 2) * (height / 2)
  const i420 = Buffer.alloc(ySize + uvSize * 2)

  const yPlane = i420
  const uPlane = i420.subarray(ySize)
  const vPlane = i420.subarray(ySize + uvSize)

  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const rgbaIdx = (j * width + i) * 4
      const r = rgba[rgbaIdx]
      const g = rgba[rgbaIdx + 1]
      const b = rgba[rgbaIdx + 2]

      // RGB to YUV
      const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
      yPlane[j * width + i] = Math.max(0, Math.min(255, y))

      // Subsample UV (every 2x2 block)
      if (j % 2 === 0 && i % 2 === 0) {
        const uvIdx = (j / 2) * (width / 2) + (i / 2)
        const u = Math.round(-0.169 * r - 0.331 * g + 0.500 * b + 128)
        const v = Math.round(0.500 * r - 0.419 * g - 0.081 * b + 128)
        uPlane[uvIdx] = Math.max(0, Math.min(255, u))
        vPlane[uvIdx] = Math.max(0, Math.min(255, v))
      }
    }
  }

  return i420
}
