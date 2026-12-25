import '../global.css'
import { useEffect } from 'react'
import { View } from 'react-native'
import { Stack } from 'expo-router'
import { DarkTheme, ThemeProvider } from 'expo-router/react-navigation'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useFonts } from 'expo-font'
import { AuthProvider, useAuth } from '../context/AuthContext'
import { isSupabaseConfigured } from '../../src/core/supabase'
import { t } from '../../src/core/strings'
import { Button, Screen, Text, Title } from '../components/ui'
import { colors } from '../lib/theme'

SplashScreen.preventAutoHideAsync().catch(() => {})

const THEME = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.canvas, card: colors.surface, primary: colors.primary, text: colors.zinc[100], border: colors.line } }

const HOME = { app: '/', onboarding: '/onboarding', auth: '/auth', reset: '/reset-password' }

/**
 * One place decides what is open (lib/gate.js); the stack shows only that.
 * The legal texts are always readable. A screen that is no longer
 * allowed sends the runner to the one that is.
 */
function Guards({ fontsReady }) {
  const { gate } = useAuth()
  const starting = gate === 'loading' || !fontsReady
  useEffect(() => {
    if (!starting) SplashScreen.hideAsync().catch(() => {})
  }, [starting])
  const app = gate === 'app'
  const home = HOME[gate] ?? '/gate'
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Protected redirectTo={home} guard={app}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="teki" />
        <Stack.Screen name="vzpon" />
        <Stack.Screen name="zdravje" />
        <Stack.Screen name="zacetek" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={app || gate === 'onboarding'}>
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={gate === 'auth'}>
        <Stack.Screen name="auth" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={gate === 'reset'}>
        <Stack.Screen name="reset-password" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected redirectTo={home} guard={['loading', 'legal', 'error', 'ended', 'ai'].includes(gate)}>
        <Stack.Screen name="gate" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Screen name="zasebnost" />
      <Stack.Screen name="pogoji" />
    </Stack>
  )
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    'Archivo-Regular': require('../assets/fonts/Archivo-Regular.ttf'),
    'Archivo-Medium': require('../assets/fonts/Archivo-Medium.ttf'),
    'Archivo-SemiBold': require('../assets/fonts/Archivo-SemiBold.ttf'),
    'Archivo-Bold': require('../assets/fonts/Archivo-Bold.ttf'),
    'ArchivoCondensed-Bold': require('../assets/fonts/ArchivoCondensed-Bold.ttf'),
  })
  const fontsReady = loaded || Boolean(error)
  if (!fontsReady) return null
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <SafeAreaProvider>
        <ThemeProvider value={THEME}>
          <AuthProvider>
            <StatusBar style="light" />
            {!isSupabaseConfigured && (
              <View className="bg-amber-400 px-4 pb-2 pt-12"><Text className="text-center text-sm font-medium text-black">{t.errors.supabaseMissing}</Text></View>
            )}
            <Guards fontsReady={fontsReady} />
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

/** A crash in a screen: say that the data is safe and offer another try (expo-router renders this). */
export function ErrorBoundary({ error, retry }) {
  console.error('[screen]', error?.message)
  return (
    <SafeAreaProvider>
      <Screen edges={['top', 'bottom']} contentClassName="flex-grow justify-center">
        <Title>Runko</Title>
        <Text className="mt-4 leading-relaxed text-zinc-300">{t.errors.renderFailed}</Text>
        <Button className="mt-6" title={t.auth.retry} onPress={retry} />
      </Screen>
    </SafeAreaProvider>
  )
}
