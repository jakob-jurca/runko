import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Animated, Pressable, RefreshControl, ScrollView, Text as RNText, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { cssInterop } from 'nativewind'
import { t } from '../../src/core/strings'
import { colors, FONTS } from '../lib/theme'
import { useReducedMotion } from '../lib/feel'
import Icon from './Icon'

// className on third-party components needs an explicit mapping in NativeWind.
cssInterop(SafeAreaView, { className: 'style' })

const WEIGHT_RE = /(?:^|\s)font-(bold|semibold|medium)\b/
const DISPLAY_RE = /(?:^|\s)display\b/
const NOT_COLOR_RE = /(?:^|\s)text-(?!(?:xs|sm|base|lg|xl|\dxl|center|left|right)\b|\[\d)/

/**
 * Archivo has one font file per weight, and React Native cannot pick them from
 * font-bold, so the class is read here. `display` is the condensed cut for
 * titles and big figures, as on the web. Text follows the phone's text size;
 * the big figures stop growing earlier, because they are large already.
 */
export function Text({ className = '', style, ...props }) {
  const display = DISPLAY_RE.test(className)
  const family = display ? FONTS.display : FONTS[className.match(WEIGHT_RE)?.[1] ?? 'regular']
  const cleaned = className.replace(DISPLAY_RE, ' ').replace(WEIGHT_RE, ' ')
  // Default colour only when the caller sets none (class order is not a tiebreaker).
  const color = NOT_COLOR_RE.test(cleaned) ? '' : 'text-zinc-100'
  return (
    <RNText
      className={`${color} ${cleaned}`}
      maxFontSizeMultiplier={display ? 1.35 : 2}
      style={[{ fontFamily: family }, display && { letterSpacing: -0.2 }, style]}
      {...props}
    />
  )
}

/** A heading: announced as one, condensed and heavy. */
export function Title({ className = '', children, ...props }) {
  return <Text accessibilityRole="header" className={`display text-zinc-50 ${/text-(\d?xl|\[)/.test(className) ? '' : 'text-5xl leading-[46px]'} ${className}`} {...props}>{children}</Text>
}

export function SectionTitle({ children, className = '' }) {
  return <Text accessibilityRole="header" className={`text-sm font-semibold text-zinc-400 ${className}`}>{children}</Text>
}

export function Spinner({ size = 'small', color = colors.primary }) {
  return <ActivityIndicator size={size} color={color} accessibilityLabel={t.common.loading} />
}

export function FullScreenSpinner({ message }) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-canvas px-8">
      <Spinner size="large" />
      {!!message && <Text className="text-center text-zinc-300" accessibilityLiveRegion="polite">{message}</Text>}
    </View>
  )
}

/**
 * A screen on the dark canvas. Scrolls, keeps taps working while the keyboard
 * is open, and pulls to refresh when there is something to refresh.
 */
export function Screen({ children, scroll = true, edges = ['top'], onRefresh, contentClassName = '', scrollRef, ...rest }) {
  const [pulling, setPulling] = useState(false)
  const pull = async () => {
    setPulling(true)
    await Promise.resolve(onRefresh()).catch(() => {})
    setPulling(false)
  }
  return (
    <SafeAreaView edges={edges} className="flex-1 bg-canvas">
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          contentContainerClassName={`px-5 pb-12 pt-3 w-full max-w-[640px] self-center ${contentClassName}`}
          refreshControl={onRefresh ? (
            <RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.primaryLight} colors={[colors.primary]} progressBackgroundColor={colors.raised} />
          ) : undefined}
          {...rest}
        >
          {children}
        </ScrollView>
      ) : children}
    </SafeAreaView>
  )
}

export function Card({ children, className = '', ...rest }) {
  return <View className={`rounded-card border border-surface-line bg-surface p-5 ${className}`} {...rest}>{children}</View>
}

const BUTTON = {
  primary: { box: 'bg-primary active:bg-primary-light', text: 'text-canvas', spinner: colors.canvas },
  ghost: { box: 'bg-surface-raised border border-surface-line active:bg-zinc-800', text: 'text-zinc-100', spinner: colors.zinc[200] },
  danger: { box: 'bg-surface-raised border border-rose-400/40 active:bg-zinc-800', text: 'text-rose-300', spinner: colors.rose },
}

/** The pill: 48 pt tall at least, and it says when it is working. */
export function Button({ title, onPress, variant = 'primary', icon, busy = false, disabled = false, className = '', accessibilityLabel, accessibilityHint }) {
  const off = disabled || busy
  const look = BUTTON[variant]
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy }}
      className={`min-h-[52px] flex-row items-center justify-center gap-2 rounded-full px-6 py-3 ${look.box} ${off ? 'opacity-40' : ''} ${className}`}
    >
      {busy ? <Spinner color={look.spinner} /> : (
        <>
          {icon && <Icon name={icon} size={20} color={variant === 'primary' ? colors.canvas : colors.zinc[100]} />}
          <Text className={`shrink text-center text-base font-semibold ${look.text}`}>{title}</Text>
        </>
      )}
    </Pressable>
  )
}

/** A quiet text action, big enough for a thumb. */
export function LinkText({ children, onPress, tone = 'primary', icon, className = '', disabled = false, role = 'button', ...rest }) {
  const text = tone === 'primary' ? 'text-primary-light' : tone === 'danger' ? 'text-rose-300' : 'text-zinc-300'
  const tint = tone === 'primary' ? colors.primaryLight : tone === 'danger' ? colors.rose : colors.zinc[300]
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={{ disabled }}
      className={`min-h-[44px] flex-row items-center gap-2 self-start active:opacity-60 ${disabled ? 'opacity-40' : ''} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={18} color={tint} />}
      <Text className={`shrink text-[15px] font-semibold leading-snug ${text}`}>{children}</Text>
    </Pressable>
  )
}

export function Label({ children }) {
  return <Text className="mb-2 text-sm font-medium text-zinc-300">{children}</Text>
}

export function Input({ label, className = '', inputRef, invalid = false, style, ...props }) {
  const [focused, setFocused] = useState(false)
  return (
    <View className={className}>
      {label && <Label>{label}</Label>}
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        placeholderTextColor={colors.zinc[500]}
        selectionColor={colors.primary}
        cursorColor={colors.primary}
        keyboardAppearance="dark"
        maxFontSizeMultiplier={1.6}
        style={[{ fontFamily: FONTS.regular, outlineStyle: 'none' }, style]}
        className={`min-h-[52px] w-full rounded-xl border bg-surface-raised px-4 py-3 text-base text-zinc-100 ${invalid ? 'border-rose-400' : focused ? 'border-primary' : 'border-surface-line'}`}
        {...props}
        onFocus={(e) => { setFocused(true); props.onFocus?.(e) }}
        onBlur={(e) => { setFocused(false); props.onBlur?.(e) }}
      />
    </View>
  )
}

/** A password field that can be shown, so one thumb can check what it typed. */
export function PasswordInput({ label, ...props }) {
  const [shown, setShown] = useState(false)
  return (
    <View>
      {label && <Label>{label}</Label>}
      <View>
        <Input accessibilityLabel={label} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} spellCheck={false} {...props} />
        <Pressable
          onPress={() => setShown((s) => !s)}
          accessibilityRole="button"
          accessibilityLabel={shown ? t.mobile.hidePassword : t.mobile.showPassword}
          className="absolute right-0 top-0 h-[52px] w-[52px] items-center justify-center"
        >
          <Icon name={shown ? 'EyeSlash' : 'Eye'} size={20} color={colors.zinc[400]} />
        </Pressable>
      </View>
    </View>
  )
}

/** A short answer in a row of short answers. */
export function Chip({ label, selected = false, onPress, disabled = false, role = 'button', className = '', accessibilityLabel }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={role === 'radio' || role === 'checkbox' ? { checked: selected, disabled } : { selected, disabled }}
      className={`min-h-[44px] items-center justify-center rounded-full px-4 py-2 ${selected ? 'bg-zinc-50' : 'bg-surface-raised active:bg-zinc-800'} ${disabled ? 'opacity-40' : ''} ${className}`}
    >
      <Text className={`text-center text-sm font-semibold ${selected ? 'text-canvas' : 'text-zinc-200'}`}>{label}</Text>
    </Pressable>
  )
}

/** Chips for one answer out of a few. */
export function Chips({ options, value, onChange, label, className = '' }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className={`flex-row flex-wrap gap-2 ${className}`}>
      {options.map((o) => <Chip key={String(o.value)} role="radio" label={o.label} selected={value === o.value} onPress={() => onChange(o.value)} />)}
    </View>
  )
}

/** One of a few answers, one per row. */
export function Option({ title, desc, selected = false, onPress, badge, raised = false, children }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`rounded-xl border-2 px-5 py-4 ${selected ? 'border-primary bg-surface-raised' : `border-transparent ${raised ? 'bg-surface-raised' : 'bg-surface'} active:opacity-80`}`}
    >
      {badge && <Text className="mb-1 text-sm font-semibold text-primary-light">{badge}</Text>}
      <Text className="text-lg font-semibold leading-snug text-zinc-50">{title}</Text>
      {desc && <Text className="mt-1 leading-relaxed text-zinc-300">{desc}</Text>}
      {children}
    </Pressable>
  )
}

/** A tick box with text that may hold links of its own. */
export function CheckRow({ checked, onChange, children, label }) {
  return (
    <View className="flex-row gap-1">
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        className="-ml-2.5 h-11 w-11 items-center justify-center"
      >
        <View className={`h-6 w-6 items-center justify-center rounded-md border-2 ${checked ? 'border-primary bg-primary' : 'border-zinc-500'}`}>
          {checked && <Icon name="Check" size={16} color={colors.canvas} />}
        </View>
      </Pressable>
      <Text className="flex-1 pt-2.5 text-[15px] leading-relaxed text-zinc-300" onPress={() => onChange(!checked)}>{children}</Text>
    </View>
  )
}

export function Toggle({ label, hint, value, onChange, disabled = false }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled }}
      className={`min-h-[60px] flex-row items-center gap-4 border-b border-surface-line py-3 ${disabled ? 'opacity-40' : ''}`}
    >
      <View className="flex-1">
        <Text className="font-semibold text-zinc-100">{label}</Text>
        {hint && <Text className="mt-0.5 text-sm text-zinc-400">{hint}</Text>}
      </View>
      <View className={`h-8 w-[52px] justify-center rounded-full p-1 ${value ? 'items-end bg-primary' : 'items-start bg-zinc-700'}`}>
        <View className={`h-6 w-6 rounded-full ${value ? 'bg-canvas' : 'bg-zinc-300'}`} />
      </View>
    </Pressable>
  )
}

export function ErrorText({ children, className = '' }) {
  if (!children) return null
  return <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" className={`text-[15px] leading-relaxed text-rose-300 ${className}`}>{children}</Text>
}

export function StatusText({ children, className = '' }) {
  if (!children) return null
  return <Text accessibilityLiveRegion="polite" className={`text-[15px] leading-relaxed text-zinc-200 ${className}`}>{children}</Text>
}

/** Something to know, with a mark in front. */
export function Notice({ icon = 'Info', tone = 'plain', title, children, className = '' }) {
  const amber = tone === 'amber'
  return (
    <View className={`flex-row gap-3 rounded-xl p-4 ${amber ? 'bg-amber-500/10' : 'bg-surface'} ${className}`}>
      <Icon name={icon} size={20} color={amber ? colors.amber : colors.primaryLight} />
      <View className="flex-1">
        {title && <Text className="font-semibold text-zinc-50">{title}</Text>}
        {typeof children === 'string' ? <Text className={`leading-relaxed ${amber ? 'text-amber-100' : 'text-zinc-300'}`}>{children}</Text> : children}
      </View>
    </View>
  )
}

/** The shape of what is coming, breathing slowly; still with reduced motion. */
export function Skeleton({ className = '' }) {
  const still = useReducedMotion()
  const fade = useRef(new Animated.Value(0.6)).current
  useEffect(() => {
    if (still) return
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 0.6, duration: 800, useNativeDriver: true }),
    ]))
    loop.start()
    return () => loop.stop()
  }, [still, fade])
  return <Animated.View accessible={false} style={{ opacity: fade }}><View className={`rounded-xl bg-surface-raised ${className}`} /></Animated.View>
}

/** Title row of a pushed screen: back, then the name. */
export function BackHeader({ title, onBack, label = t.common.back }) {
  return (
    <View className="mb-3">
      <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={label} className="-ml-3 h-12 w-12 items-center justify-center active:opacity-60">
        <Icon name="CaretLeft" size={22} color={colors.zinc[200]} />
      </Pressable>
      {title && <Title className="mt-1">{title}</Title>}
    </View>
  )
}

/** A row that opens another screen. */
export function LinkRow({ title, detail, onPress, icon, tone }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="min-h-[56px] flex-row items-center gap-3 border-b border-surface-line py-3 active:opacity-60">
      {icon && <Icon name={icon} size={20} color={tone === 'danger' ? colors.rose : colors.zinc[400]} />}
      <View className="flex-1">
        <Text className={`font-semibold ${tone === 'danger' ? 'text-rose-300' : 'text-zinc-100'}`}>{title}</Text>
        {detail && <Text className="mt-0.5 text-sm text-zinc-400">{detail}</Text>}
      </View>
      <Icon name="CaretRight" size={16} color={colors.zinc[500]} />
    </Pressable>
  )
}
