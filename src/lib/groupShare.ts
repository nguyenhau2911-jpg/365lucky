export interface GroupShareInput {
  title: string
  who: string
  reason: string
  fine: string
  footer: string
  waived: boolean
}

const SIZE = 1080

/** Breaks `text` into lines that fit `maxWidth`, at most `maxLines` (the last line is shortened with an ellipsis). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth || !line) line = next
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    lines.length = maxLines
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s*\S*$/, '')}...`
  }
  return lines
}

/** A square picture of a wheel result for the group chat: who, why and how much. */
export async function renderGroupShare(input: GroupShareInput): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  const font = '"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif'

  const bg = ctx.createLinearGradient(0, 0, 0, SIZE)
  bg.addColorStop(0, '#0B1020')
  bg.addColorStop(1, '#111A38')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#141B34'
  ctx.beginPath()
  ctx.roundRect(70, 70, SIZE - 140, SIZE - 140, 48)
  ctx.fill()
  ctx.strokeStyle = '#25305A'
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#9AA4C7'
  ctx.font = `700 40px ${font}`
  ctx.fillText(input.title.toUpperCase(), SIZE / 2, 190)

  // A little wheel.
  const colors = ['#F7C65A', '#34D399', '#60A5FA', '#F59E0B', '#F87171', '#F5B83D', '#a78bfa', '#f472b6']
  const cx = SIZE / 2
  const cy = 420
  const r = 150
  colors.forEach((c, i) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, r, ((i * 45 - 90) * Math.PI) / 180, (((i + 1) * 45 - 90) * Math.PI) / 180)
    ctx.closePath()
    ctx.fill()
  })
  ctx.fillStyle = '#141B34'
  ctx.beginPath()
  ctx.arc(cx, cy, 26, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#F2F4FA'
  ctx.beginPath()
  ctx.moveTo(cx, cy - r - 24)
  ctx.lineTo(cx - 18, cy - r + 8)
  ctx.lineTo(cx + 18, cy - r + 8)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#F2F4FA'
  ctx.font = `800 54px ${font}`
  wrap(ctx, input.who, 840, 1).forEach((l, i) => ctx.fillText(l, SIZE / 2, 660 + i * 62))

  ctx.fillStyle = '#9AA4C7'
  ctx.font = `500 38px ${font}`
  wrap(ctx, input.reason, 800, 3).forEach((l, i) => ctx.fillText(l, SIZE / 2, 740 + i * 50))

  ctx.fillStyle = input.waived ? '#34D399' : '#F7C65A'
  ctx.font = `800 76px ${font}`
  ctx.fillText(input.fine, SIZE / 2, 930)

  ctx.fillStyle = '#9AA4C7'
  ctx.font = `600 30px ${font}`
  ctx.fillText(input.footer, SIZE / 2, 1000)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('could not make the picture'))), 'image/png'))
}
