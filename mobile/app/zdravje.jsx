import { useRouter } from 'expo-router'
import { t } from '../../src/core/strings'
import { useAuth } from '../context/AuthContext'
import HealthProfile from '../components/HealthProfile'
import { BackHeader, Screen, Text } from '../components/ui'

export default function Health() {
  const router = useRouter()
  const { profile, refreshProfile } = useAuth()
  if (!profile) return null
  return (
    <Screen edges={['top', 'bottom']}>
      <BackHeader title={t.settings.health.title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} />
      <HealthProfile profile={profile} onChanged={() => refreshProfile().catch(() => {})} />
      <Text className="mt-8 text-sm leading-relaxed text-zinc-400">{t.mobile.health}</Text>
    </Screen>
  )
}
