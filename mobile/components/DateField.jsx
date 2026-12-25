import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { t } from '../../src/core/strings'
import { fullDateSl, todayISO } from '../../src/core/dates'
import { colors } from '../lib/theme'
import { toTime } from '../lib/reminders'
import Icon from './Icon'
import { Input, Label, Text } from './ui'

const fromIso = (s) => {
  const d = new Date(`${s}T12:00:00`)
  return Number.isNaN(d.getTime()) ? new Date() : d
}
const atMinute = (m) => {
  const d = new Date()
  d.setHours(Math.floor(m / 60), m % 60, 0, 0)
  return d
}

/** The phone's own picker behind a field that reads like the others. */
function PickerField({ label, hint, text, mode, value, onPick, min, max, icon }) {
  const [open, setOpen] = useState(false)
  const press = () => {
    if (Platform.OS !== 'android') return setOpen((o) => !o)
    DateTimePickerAndroid.open({
      value, mode, is24Hour: true, minimumDate: min, maximumDate: max,
      onChange: (event, d) => event.type === 'set' && d && onPick(d),
    })
  }
  return (
    <View>
      {label && <Label>{label}</Label>}
      <Pressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={`${label ? `${label}, ` : ''}${text}`}
        accessibilityHint={hint}
        accessibilityState={{ expanded: open }}
        className={`min-h-[52px] flex-row items-center justify-between rounded-xl border bg-surface-raised px-4 py-3 ${open ? 'border-primary' : 'border-surface-line'}`}
      >
        <Text className="flex-1 text-base">{text}</Text>
        <Icon name={icon} size={20} color={colors.zinc[400]} />
      </Pressable>
      {Platform.OS === 'ios' && open && (
        <DateTimePicker
          value={value}
          mode={mode}
          display={mode === 'date' ? 'inline' : 'spinner'}
          locale="sl-SI"
          minimumDate={min}
          maximumDate={max}
          themeVariant="dark"
          accentColor={colors.primary}
          onChange={(_, d) => d && onPick(d)}
        />
      )}
    </View>
  )
}

/** A date as YYYY-MM-DD. The browser preview has no native picker and takes text. */
export default function DateField({ label, value, onChange, min, max }) {
  if (Platform.OS === 'web') {
    return <Input label={label} value={value} onChangeText={onChange} placeholder="LLLL-MM-DD" autoCapitalize="none" />
  }
  return (
    <PickerField
      label={label}
      hint={t.mobile.pickDate}
      icon="CalendarBlank"
      mode="date"
      text={value ? fullDateSl(value) : t.mobile.pickDate}
      value={fromIso(value || min || todayISO())}
      min={min ? fromIso(min) : undefined}
      max={max ? fromIso(max) : undefined}
      onPick={(d) => onChange(todayISO(d))}
    />
  )
}

/** A time of day as minutes after midnight. */
export function TimeField({ label, value, onChange }) {
  const [text, setText] = useState(toTime(value))
  if (Platform.OS === 'web') {
    const type = (s) => {
      setText(s)
      const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(s)
      if (m) onChange(Number(m[1]) * 60 + Number(m[2]))
    }
    return <Input label={label} value={text} onChangeText={type} placeholder="17:30" />
  }
  return (
    <PickerField label={label} hint={t.mobile.pickTime} icon="BellSimple" mode="time" text={toTime(value)} value={atMinute(value)} onPick={(d) => onChange(d.getHours() * 60 + d.getMinutes())} />
  )
}
