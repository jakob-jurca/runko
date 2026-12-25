import Svg, { Path } from 'react-native-svg'
import { ICONS } from './icon-paths'
import { colors } from '../lib/theme'

/** Decorative by default: what an icon means is said by the control around it. */
export default function Icon({ name, size = 20, color = colors.zinc[300], label }) {
  const spoken = label ? { accessible: true, accessibilityRole: 'image', accessibilityLabel: label } : { accessible: false, 'aria-hidden': true }
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" {...spoken}>
      <Path d={ICONS[name]} fill={color} />
    </Svg>
  )
}
