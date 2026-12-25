import { Pressable, View } from 'react-native'
import { t } from '../../src/core/strings'
import { buzz } from '../lib/feel'
import { dot } from '../lib/onboarding-seed'
import { FONTS } from '../lib/theme'
import { Input, Text } from './ui'

/**
 * A number with its unit inside the field. The runner types and sees a comma,
 * the value kept is what Number() understands. `big` is for the two figures
 * of a run.
 */
export function UnitInput({ unit, value, onChange, decimal = false, big = false, label, className = '', ...props }) {
  return (
    <View className={className}>
      <View>
        <Input
          label={label}
          value={String(value ?? '').replace('.', ',')}
          onChangeText={(s) => onChange(dot(s).replace(decimal ? /[^\d.]/g : /\D/g, ''))}
          keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
          maxLength={7}
          {...(big ? { style: { fontFamily: FONTS.display, fontSize: 30, height: 72, paddingRight: 56, outlineStyle: 'none' }, maxFontSizeMultiplier: 1.2 } : {})}
          {...props}
        />
        {unit && <Text className={`absolute right-4 text-sm text-zinc-400 ${big ? 'bottom-[26px]' : 'bottom-4'}`} style={{ pointerEvents: 'none' }} accessible={false}>{unit}</Text>}
      </View>
    </View>
  )
}

/** Effort 1-5 as a climb: each step is a taller bar, the word is underneath. */
export function EffortScale({ value, onChange }) {
  const chosen = t.log.efforts.find((e) => e.v === value)
  return (
    <View>
      <View className="h-20 flex-row items-end gap-1.5" accessibilityRole="radiogroup" accessibilityLabel={t.log.effort}>
        {t.log.efforts.map((e) => (
          <Pressable
            key={e.v}
            onPress={() => { buzz('tap'); onChange(e.v) }}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === e.v }}
            accessibilityLabel={e.label}
            className="h-20 flex-1 justify-end"
          >
            <View className={`rounded-xl ${e.v <= value ? 'bg-primary' : 'bg-surface-raised'}`} style={{ height: `${28 + e.v * 14}%`, opacity: e.v <= value ? 0.4 + e.v * 0.12 : 1 }} />
          </Pressable>
        ))}
      </View>
      <Text className="mt-2 font-semibold text-zinc-100" accessibilityLiveRegion="polite">{chosen?.label}</Text>
    </View>
  )
}
