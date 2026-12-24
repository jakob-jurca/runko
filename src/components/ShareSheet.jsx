import { useEffect, useRef, useState } from 'react'
import { DownloadSimple, ShareNetwork } from '@phosphor-icons/react'
import { metres, t } from '../core/strings'
import { clock } from '../web/feel'
import { track } from '../web/track'
import Dialog from './Dialog'

const S = t.share
const W = 1080
const H = 1350

/**
 * A picture of one run. It is drawn on this device and leaves it only when the
 * runner picks where to send it. No name, no date, no place; time and distance
 * are the runner's choice.
 */
function draw(canvas, { run, height, title, showKm, showTime }) {
  const g = canvas.getContext('2d')
  canvas.width = W
  canvas.height = H
  g.fillStyle = '#12100E'
  g.fillRect(0, 0, W, H)
  const pts = [[0, 1130], [120, 1080], [230, 1105], [360, 960], [450, 1000], [600, 820], [690, 860], [840, 640], [930, 690], [1080, 520]]
  const path = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))) }
  path()
  g.lineTo(W, H); g.lineTo(0, H); g.closePath()
  g.fillStyle = 'rgba(249,115,22,0.2)'
  g.fill()
  path()
  g.strokeStyle = '#F97316'; g.lineWidth = 9; g.lineJoin = 'round'
  g.stroke()

  const font = (size, weight = 700) => { g.font = `${weight} ${size}px Archivo, system-ui, sans-serif` }
  try { g.fontStretch = 'condensed' } catch { /* older browsers: normal width */ }
  g.textBaseline = 'alphabetic'
  g.fillStyle = '#FAF6F1'
  let size = 108
  const lines = () => {
    font(size)
    const out = []
    for (const word of title.split(' ')) {
      const last = out[out.length - 1]
      if (last && g.measureText(`${last} ${word}`).width < W - 160) out[out.length - 1] = `${last} ${word}`
      else out.push(word)
    }
    return out
  }
  while (lines().length > 2 && size > 64) size -= 8
  lines().forEach((l, i) => g.fillText(l, 80, 190 + i * size * 1.02))
  const after = 190 + lines().length * size * 1.02
  font(76)
  g.fillStyle = '#FB923C'
  g.fillText([showKm && `${String(run.distance).replace('.', ',')} km`, showTime && clock(run.duration)].filter(Boolean).join('   '), 80, after + 40)
  font(60)
  g.fillStyle = '#FAF6F1'
  g.fillText(`${S.height} ${metres(height)} m`, 80, H - 90)
  g.textAlign = 'right'
  g.fillText('Runko', W - 80, H - 90)
  g.textAlign = 'left'
}

export default function ShareSheet({ run, height, title, userId, onClose }) {
  const canvas = useRef(null)
  const [showKm, setShowKm] = useState(true)
  const [showTime, setShowTime] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    const paint = () => live && canvas.current && draw(canvas.current, { run, height, title, showKm, showTime })
    paint()
    document.fonts?.ready.then(paint)
    return () => { live = false }
  }, [run, height, title, showKm, showTime])

  const send = async () => {
    setError('')
    const blob = await new Promise((done) => canvas.current.toBlob(done, 'image/png'))
    if (!blob) return setError(S.failed)
    const file = new File([blob], 'runko-tek.png', { type: 'image/png' })
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] })
      else {
        const url = URL.createObjectURL(blob)
        const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
      }
      track(userId, 'share')
      onClose()
    } catch (err) {
      if (err.name !== 'AbortError') setError(S.failed)
    }
  }

  const canSend = typeof navigator.canShare === 'function'
  return (
    <Dialog labelledBy="share-title" onClose={onClose}>
      <h2 id="share-title" className="display text-3xl">{S.title}</h2>
      <canvas ref={canvas} className="mx-auto mt-4 block w-full max-w-[220px] rounded-xl" role="img" aria-label={S.preview} />
      <div className="mt-4 flex justify-center gap-2">
        <button type="button" className="chip" aria-pressed={showKm} onClick={() => setShowKm((v) => !v)}>{S.distance}</button>
        <button type="button" className="chip" aria-pressed={showTime} onClick={() => setShowTime((v) => !v)}>{S.time}</button>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-zinc-400">{S.privacy}</p>
      {error && <p className="mt-3 text-sm text-rose-300" role="alert">{error}</p>}
      <button onClick={send} className="btn-primary mt-5 w-full">
        {canSend ? <ShareNetwork size={18} aria-hidden /> : <DownloadSimple size={18} aria-hidden />} {canSend ? S.send : S.save}
      </button>
      <button onClick={onClose} className="link mt-1 w-full justify-center !text-zinc-300">{t.common.cancel}</button>
    </Dialog>
  )
}
