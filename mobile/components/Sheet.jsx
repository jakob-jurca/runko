import { useEffect, useRef, useState } from 'react'
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { t } from '../../src/core/strings'
import { reducedMotion } from '../lib/feel'
import { Text } from './ui'

/**
 * A bottom sheet: rises from below, follows a downward drag on its handle and
 * closes on a tap outside, on the Android back gesture and for screen readers
 * by its close button. Stays above the keyboard. `busy` holds it open.
 *
 * Rendered only while open; onClosed runs after it has slid away.
 */
export default function Sheet({ title, onClose, busy = false, children }) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const y = useRef(new Animated.Value(reducedMotion() ? 0 : height)).current
  const [closing, setClosing] = useState(false)
  const latest = useRef({ onClose, busy })
  latest.current = { onClose, busy }

  useEffect(() => {
    if (!reducedMotion()) Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 260, mass: 0.9 }).start()
  }, [y])

  const close = () => {
    if (latest.current.busy || closing) return
    if (reducedMotion()) return latest.current.onClose()
    setClosing(true)
    Animated.timing(y, { toValue: height, duration: 180, useNativeDriver: true }).start(() => latest.current.onClose())
  }
  const closeRef = useRef(close)
  closeRef.current = close

  const drag = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
    onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if ((g.dy > 110 || g.vy > 0.9) && !latest.current.busy) closeRef.current()
      else Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 260 }).start()
    },
  })).current

  const shade = y.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' })
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.65)', opacity: shade }}>
          <Pressable style={{ flex: 1 }} onPress={close} accessible={false} importantForAccessibility="no" />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          style={{ transform: [{ translateY: y }], maxHeight: height * 0.9, width: '100%', maxWidth: 640, alignSelf: 'center' }}
        >
          <View className="rounded-t-[28px] bg-surface" style={{ maxHeight: height * 0.9 }}>
            <View {...drag.panHandlers} className="items-center pb-2 pt-3">
              <View className="h-1.5 w-11 rounded-full bg-zinc-600" />
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              bounces={false}
              contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: insets.bottom + 20 }}
            >
              {title && <Text accessibilityRole="header" className="display mb-3 text-3xl leading-[32px] text-zinc-50">{title}</Text>}
              {typeof children === 'function' ? children(close) : children}
              {!busy && (
                <Pressable onPress={close} accessibilityRole="button" className="mt-2 min-h-[48px] items-center justify-center active:opacity-60">
                  <Text className="font-semibold text-zinc-300">{t.mobile.close}</Text>
                </Pressable>
              )}
            </ScrollView>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
