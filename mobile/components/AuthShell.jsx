import { View } from 'react-native'
import Logo, { Route } from './Logo'
import { Screen, Text, Title } from './ui'

/** The frame for the screens before the app: login, new password, terms, AI choice, ended access. */
export default function AuthShell({ title, subtitle, children, compact = false }) {
  return (
    <Screen edges={['top', 'bottom']} contentClassName="px-6">
      <View className="flex-row items-center gap-2.5">
        <Logo size={40} />
        <Text className="display text-2xl text-zinc-50">Runko</Text>
      </View>
      <View className={compact ? 'mt-4' : 'mt-6'}><Route height={compact ? 56 : 84} /></View>
      <Title className="mt-7">{title}</Title>
      {subtitle && <Text className="mt-3 leading-relaxed text-zinc-300">{subtitle}</Text>}
      <View className="mt-7">{children}</View>
    </Screen>
  )
}
