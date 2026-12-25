import Svg, { Path, Rect } from 'react-native-svg'
import { colors } from '../lib/theme'
import Measured from './Measured'

export default function Logo({ size = 40 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <Rect width="64" height="64" rx="14" fill={colors.surface} />
      <Path d="M14 44 L26 20 L34 36 L40 26 L50 44" fill="none" stroke={colors.primary} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

/** The logo's ridge as a route across the screens before the app. */
const POINTS = [[0, 78], [34, 70], [58, 74], [92, 52], [116, 60], [150, 38], [172, 50], [214, 20], [240, 44], [262, 30], [300, 66], [340, 54], [400, 72]]
export function Route({ height = 96 }) {
  return (
    <Measured height={height} bleed={24}>
      {(W) => {
        const line = POINTS.map(([x, y]) => `${(x / 400) * W},${(y / 100) * height}`).join(' L')
        return (
          <>
            <Path d={`M${line} L${W},${height} L0,${height} Z`} fill={colors.primary} fillOpacity={0.12} />
            <Path d={`M${line}`} fill="none" stroke={colors.primary} strokeWidth={3} strokeLinejoin="round" />
          </>
        )
      }}
    </Measured>
  )
}
