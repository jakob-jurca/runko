import { useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import Svg from 'react-native-svg'

/**
 * A drawing as wide as its place, in real points: lines keep their thickness
 * on every phone without relying on non-scaling strokes. The first frame uses
 * the window width, so nothing jumps in.
 *
 * @param {(width: number) => React.ReactNode} props.children
 */
export default function Measured({ height, label, bleed = 0, className = '', children }) {
  const window = useWindowDimensions()
  const [width, setWidth] = useState(Math.min(window.width, 640) - (bleed ? 0 : 40))
  return (
    <View
      className={className}
      style={{ height, marginHorizontal: -bleed }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible={Boolean(label)}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!label}
    >
      {width > 0 && <Svg width={width} height={height}>{children(width)}</Svg>}
    </View>
  )
}
