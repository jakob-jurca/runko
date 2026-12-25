import { useRef, useState } from 'react'
import { View } from 'react-native'
import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg'
import { metres, t } from '../../src/core/strings'
import { clock } from '../lib/feel'
import { sharePng } from '../lib/files'
import { FONTS, colors } from '../lib/theme'
import { track } from '../lib/track'
import Sheet from './Sheet'
import { Button, Chip, ErrorText, Text } from './ui'

const S = t.share
const W = 1080
const H = 1350
const POINTS = 'M0,1130 L120,1080 L230,1105 L360,960 L450,1000 L600,820 L690,860 L840,640 L930,690 L1080,520'

/** The title on at most two lines; Archivo Condensed is about 0.45 em wide. */
function lay(title) {
  for (let size = 108; ; size -= 8) {
    const fits = Math.floor((W - 160) / (size * 0.45))
    const lines = title.split(' ').reduce((out, word) => {
      const last = out[out.length - 1]
      if (last && `${last} ${word}`.length <= fits) return [...out.slice(0, -1), `${last} ${word}`]
      return [...out, word]
    }, [])
    if (lines.length <= 2 || size <= 64) return { size, lines }
  }
}

/**
 * A picture of one run, drawn on this phone; it leaves only when the runner
 * picks where to send it. No name, no date, no place; time and distance are
 * the runner's choice.
 */
export default function ShareSheet({ run, height, title, userId, onClose }) {
  const svg = useRef(null)
  const [showKm, setShowKm] = useState(true)
  const [showTime, setShowTime] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { size, lines } = lay(title)
  const facts = [showKm && `${String(run.distance).replace('.', ',')} km`, showTime && clock(run.duration)].filter(Boolean).join('   ')

  const send = async () => {
    setError('')
    setBusy(true)
    try {
      const png = await new Promise((done, fail) => {
        const timer = setTimeout(() => fail(new Error('timeout')), 8000)
        svg.current.toDataURL((data) => { clearTimeout(timer); done(data) }, { width: W, height: H })
      })
      await sharePng('runko-tek.png', png.replace(/^data:image\/png;base64,/, '').replace(/\s/g, ''))
      track(userId, 'share')
    } catch (err) {
      console.warn('[share]', err?.message)
      setError(S.failed)
    }
    setBusy(false)
  }

  const words = { fontFamily: FONTS.display, fill: colors.zinc[50] }
  return (
    <Sheet title={S.title} onClose={onClose} busy={busy}>
      <View className="items-center">
        <View accessible accessibilityRole="image" accessibilityLabel={S.preview} className="overflow-hidden rounded-xl">
          <Svg ref={svg} width={216} height={270} viewBox={`0 0 ${W} ${H}`}>
            <Rect width={W} height={H} fill={colors.canvas} />
            <Path d={`${POINTS} L${W},${H} L0,${H} Z`} fill={colors.primary} fillOpacity={0.2} />
            <Path d={POINTS} fill="none" stroke={colors.primary} strokeWidth={9} strokeLinejoin="round" />
            {lines.map((l, i) => <SvgText key={l} x={80} y={190 + i * size * 1.02} fontSize={size} {...words}>{l}</SvgText>)}
            <SvgText x={80} y={230 + lines.length * size * 1.02} fontSize={76} {...words} fill={colors.primaryLight}>{facts}</SvgText>
            <SvgText x={80} y={H - 90} fontSize={60} {...words}>{`${S.height} ${metres(height)} m`}</SvgText>
            <SvgText x={W - 80} y={H - 90} fontSize={60} textAnchor="end" {...words}>Runko</SvgText>
          </Svg>
        </View>
        <View className="mt-4 flex-row gap-2">
          <Chip label={S.distance} role="checkbox" selected={showKm} onPress={() => setShowKm((v) => !v)} />
          <Chip label={S.time} role="checkbox" selected={showTime} onPress={() => setShowTime((v) => !v)} />
        </View>
      </View>
      <Text className="mt-4 text-sm leading-relaxed text-zinc-400">{S.privacy}</Text>
      <ErrorText className="mt-3">{error}</ErrorText>
      <Button className="mt-5" icon="ShareNetwork" title={S.send} onPress={send} busy={busy} />
    </Sheet>
  )
}
