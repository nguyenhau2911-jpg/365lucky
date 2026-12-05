import { downloadBlob } from '@/lib/download'

export interface ShareCardInput {
  appName: string
  heading: string
  badge: string
  description: string
  /** Plan progress, 0 to 100. */
  progress: number
  progressLabel: string
  footer: string
}

const SIZE = 1080

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

/** Draws a square image for sharing. It shows the badge and plan progress only: no address and no amounts. */
export async function renderShareCard(input: ShareCardInput): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')

  const bg = ctx.createLinearGradient(0, 0, 0, SIZE)
  bg.addColorStop(0, '#0B1020')
  bg.addColorStop(1, '#111A38')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, SIZE, SIZE)

  ctx.fillStyle = '#141B34'
  roundRect(ctx, 80, 80, SIZE - 160, SIZE - 160, 48)
  ctx.fill()
  ctx.strokeStyle = '#25305A'
  ctx.lineWidth = 3
  ctx.stroke()

  const font = '"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#9AA4C7'
  ctx.font = `600 36px ${font}`
  ctx.fillText(input.appName.toUpperCase(), SIZE / 2, 200)

  // A gold medal with a star.
  const gold = ctx.createLinearGradient(SIZE / 2 - 130, 280, SIZE / 2 + 130, 540)
  gold.addColorStop(0, '#F7C65A')
  gold.addColorStop(1, '#F2A900')
  ctx.fillStyle = gold
  ctx.beginPath()
  ctx.arc(SIZE / 2, 400, 130, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1A1200'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 80 : 34
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    const px = SIZE / 2 + Math.cos(angle) * radius
    const py = 400 + Math.sin(angle) * radius
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#9AA4C7'
  ctx.font = `600 34px ${font}`
  ctx.fillText(input.heading, SIZE / 2, 595)

  ctx.fillStyle = '#F2F4FA'
  ctx.font = `800 70px ${font}`
  const titleLines = wrapText(ctx, input.badge, SIZE - 300)
  titleLines.slice(0, 2).forEach((line, i) => ctx.fillText(line, SIZE / 2, 680 + i * 78))

  ctx.fillStyle = '#9AA4C7'
  ctx.font = `500 34px ${font}`
  const descY = 680 + Math.min(titleLines.length, 2) * 78 + 10
  wrapText(ctx, input.description, SIZE - 300)
    .slice(0, 2)
    .forEach((line, i) => ctx.fillText(line, SIZE / 2, descY + i * 44))

  // Progress bar.
  const barX = 200
  const barW = SIZE - 400
  const barY = 850
  ctx.fillStyle = '#25305A'
  roundRect(ctx, barX, barY, barW, 22, 11)
  ctx.fill()
  const pct = Math.max(0, Math.min(100, input.progress))
  if (pct > 0) {
    ctx.fillStyle = gold
    roundRect(ctx, barX, barY, Math.max(22, (barW * pct) / 100), 22, 11)
    ctx.fill()
  }
  ctx.fillStyle = '#F2F4FA'
  ctx.font = `700 32px ${font}`
  ctx.fillText(input.progressLabel, SIZE / 2, barY + 70)

  ctx.fillStyle = '#9AA4C7'
  ctx.font = `500 28px ${font}`
  ctx.fillText(input.footer, SIZE / 2, SIZE - 120)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('could not make the image'))), 'image/png')
  })
}

/** Opens the share sheet with the picture when the browser can, otherwise saves the picture. */
export async function shareOrDownload(blob: Blob, filename: string, text: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' })
  try {
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text })
      return 'shared'
    }
  } catch (error) {
    // Closing the share sheet is not a failure.
    if (error instanceof DOMException && error.name === 'AbortError') return 'shared'
  }
  downloadBlob(filename, blob)
  return 'downloaded'
}
