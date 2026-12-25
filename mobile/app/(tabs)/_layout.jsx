import { useEffect } from 'react'
import { AppState, useWindowDimensions } from 'react-native'
import { Tabs, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { t } from '../../../src/core/strings'
import Icon from '../../components/Icon'
import { useAuth } from '../../context/AuthContext'
import { buzz } from '../../lib/feel'
import { onReminderTap } from '../../lib/notifications'
import { colors, FONTS } from '../../lib/theme'
import { noteOpened } from '../../lib/track'

const TABS = [
  ['index', t.nav.home, 'PersonSimpleRun'],
  ['plan', t.nav.plan, 'Mountains'],
  ['log', t.nav.log, 'PlusCircle'],
  ['chat', t.nav.coach, 'ChatCircleText'],
  ['settings', t.nav.settings, 'GearSix'],
]

/** The five places of the app, in the web's order. Who gets here is decided in app/_layout.jsx. */
export default function TabsLayout() {
  const { profile } = useAuth()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const { width } = useWindowDimensions()
  const userId = profile?.id

  useEffect(() => {
    if (!userId) return
    noteOpened(userId)
    const sub = AppState.addEventListener('change', (s) => s === 'active' && noteOpened(userId))
    return () => sub.remove()
  }, [userId])
  useEffect(() => onReminderTap((url) => router.navigate(url)), [router])

  return (
    <Tabs
      backBehavior="firstRoute"
      screenListeners={{ tabPress: () => buzz('tap') }}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primaryLight,
        tabBarInactiveTintColor: colors.zinc[400],
        tabBarAllowFontScaling: false,
        tabBarLabelStyle: { fontFamily: FONTS.semibold, fontSize: width < 350 ? 10.5 : 12, lineHeight: 16 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, height: 66 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 6 },
        sceneStyle: { backgroundColor: colors.canvas },
      }}
    >
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color, focused }) => <Icon name={focused ? `${icon}Fill` : icon} size={26} color={color} /> }} />
      ))}
    </Tabs>
  )
}
