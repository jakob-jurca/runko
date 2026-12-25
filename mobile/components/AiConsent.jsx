import { useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { supabase } from '../../src/core/supabase'
import { t } from '../../src/core/strings'
import { aiChoiceData } from '../lib/consent'
import { Button, ErrorText, LinkText, Text } from './ui'

const A = t.mobile.ai

/** Stores the choice with the account; the new session then reaches AuthContext. */
export async function saveAiChoice(allow) {
  const { error } = await supabase.auth.updateUser({ data: aiChoiceData(allow) })
  return !error
}

/**
 * What goes to the AI provider, who that is, and the question. Both answers
 * are equally easy to give, and the app works with either.
 */
export default function AiConsent({ onDone }) {
  const router = useRouter()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const choose = async (allow) => {
    setBusy(allow ? 'yes' : 'no')
    setError('')
    const ok = await saveAiChoice(allow)
    setBusy(null)
    if (ok) onDone?.()
    else setError(A.failed)
  }
  return (
    <View>
      <Text accessibilityRole="header" className="font-semibold text-zinc-50">{A.sentTitle}</Text>
      <View className="mt-2 gap-2">
        {A.sent.map((line) => (
          <View key={line} className="flex-row gap-3">
            <View className="mt-[9px] h-1.5 w-1.5 rounded-full bg-primary" />
            <Text className="flex-1 leading-relaxed text-zinc-300">{line}</Text>
          </View>
        ))}
      </View>
      <Text accessibilityRole="header" className="mt-5 font-semibold text-zinc-50">{A.notSentTitle}</Text>
      <Text className="mt-1 leading-relaxed text-zinc-300">{A.notSent}</Text>
      <Text className="mt-4 leading-relaxed text-zinc-300">{A.use} {A.without}</Text>
      <LinkText className="mt-1" role="link" onPress={() => router.push('/zasebnost')}>{t.legal.privacy}</LinkText>
      <View className="mt-4 gap-3">
        <ErrorText>{error}</ErrorText>
        <Button title={A.allow} onPress={() => choose(true)} busy={busy === 'yes'} disabled={busy === 'no'} />
        <Button title={A.decline} variant="ghost" onPress={() => choose(false)} busy={busy === 'no'} disabled={busy === 'yes'} />
      </View>
      <Text className="mt-4 text-center text-sm text-zinc-400">{A.change}</Text>
    </View>
  )
}
