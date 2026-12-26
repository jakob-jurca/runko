import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { LEGAL_VERSION } from '../../src/core/legal'
import { t } from '../../src/core/strings'
import { mentionsPayment } from '../lib/neutral'
import { useAiProvider } from '../lib/use-ai-provider'
import { BackHeader, LinkText, Screen, Text } from './ui'

// This app sells nothing, so the terms leave out the part about paying. The
// privacy policy is always whole: it must name every processor.
const terms = () => t.legal.termsDoc.filter(([heading]) => !mentionsPayment(heading))

/** The privacy policy and the terms, readable signed in or out. */
export default function LegalDoc({ doc }) {
  const router = useRouter()
  useAiProvider()
  const privacy = doc === 'privacy'
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  return (
    <Screen edges={['top', 'bottom']}>
      <BackHeader title={privacy ? t.legal.privacy : t.legal.terms} onBack={back} />
      {t.legal.draftBadge && <Text className="text-sm font-semibold text-primary-light">{t.legal.draftBadge}</Text>}
      <Text className="mt-1 text-sm text-zinc-400">{t.legal.updated(LEGAL_VERSION)}</Text>
      {t.legal.draftNote && <Text className="mt-3 text-sm leading-relaxed text-zinc-300">{t.legal.draftNote}</Text>}
      {(privacy ? t.legal.privacyDoc : terms()).map(([heading, ...paragraphs]) => (
        <View key={heading} className="mt-7">
          <Text accessibilityRole="header" className="display text-2xl text-zinc-50">{heading}</Text>
          {paragraphs.map((p) => <Text key={p} selectable className="mt-2 leading-relaxed text-zinc-300">{p}</Text>)}
        </View>
      ))}
      <LinkText className="mt-8" onPress={() => router.replace(privacy ? '/pogoji' : '/zasebnost')}>{privacy ? t.legal.terms : t.legal.privacy}</LinkText>
    </Screen>
  )
}
