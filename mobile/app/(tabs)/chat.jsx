import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from '../../context/AuthContext'
import { chatLeft } from '../../../src/core/subscription'
import { getChatMessages, addChatMessage, deleteChatMessages, getPlans, getWorkouts, getActiveBreak, currentWeekNumber } from '../../../src/core/db'
import { askCoach, extractMemories, friendlyAiMessage } from '../../../src/core/ai'
import { getMemories, saveExtractedMemories } from '../../../src/core/memory'
import { friendlyError } from '../../../src/core/errors'
import { t } from '../../../src/core/strings'
import AiConsent from '../../components/AiConsent'
import Icon from '../../components/Icon'
import Logo from '../../components/Logo'
import { ReportSheet } from '../../components/ReportAnswer'
import Sheet from '../../components/Sheet'
import { Button, ErrorText, LinkText, Option, Screen, Skeleton, Spinner, Text, Title } from '../../components/ui'
import { neutral } from '../../lib/neutral'
import { note } from '../../lib/notes'
import { FONTS, colors } from '../../lib/theme'

const PAGE_SIZE = 50
const MAX_CHARS = 1000 // as in the web's ChatComposer

export default function ChatTab() {
  const { ai, profile } = useAuth()
  return ai === 'allowed' ? <Chat key={profile.id} /> : <ChatOff />
}

/** Without permission nothing is sent, so there is no conversation: say what it needs. */
function ChatOff() {
  const [open, setOpen] = useState(false)
  const A = t.mobile.ai
  return (
    <Screen contentClassName="flex-grow justify-center">
      <Title>{A.off}</Title>
      <Text className="mt-4 leading-relaxed text-zinc-300">{A.offBody}</Text>
      <Button className="mt-7" title={A.read} onPress={() => setOpen(true)} />
      {open && (
        <Sheet title={A.title} onClose={() => setOpen(false)}>
          <Text className="mb-5 leading-relaxed text-zinc-300">{A.intro}</Text>
          <AiConsent onDone={() => setOpen(false)} />
        </Sheet>
      )}
    </Screen>
  )
}

/**
 * One ongoing conversation. The screen holds the last 50 messages and loads
 * older ones on request; the model sees the last 20 (core/ai.js). The list is
 * inverted, so it opens at the newest message without travelling there.
 */
function Chat() {
  const { profile, access, refreshAccess } = useAuth()
  const hiddenKey = `runko_hidden_${profile.id}`
  const [messages, setMessages] = useState(null)
  const [ctx, setCtx] = useState({ plans: [], currentWeek: null, workouts: [], memories: [], healthBreak: null })
  const [thinking, setThinking] = useState(false)
  const [error, setError] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const [clearing, setClearing] = useState(null) // null | 'ask' | 'busy'
  const [reporting, setReporting] = useState(null)
  const [hidden, setHidden] = useState(() => (note.get(hiddenKey) ?? '').split(',').filter(Boolean))

  /** What the coach needs to know; read again whenever the tab opens, so a run logged a minute ago counts. */
  const loadCtx = useCallback(async () => {
    const [plans, workouts, memories, healthBreak] = await Promise.all([
      getPlans(profile.id), getWorkouts(profile.id, { limit: 10 }), getMemories(profile.id).catch(() => []), getActiveBreak(profile.id).catch(() => null),
    ])
    setCtx({ plans, currentWeek: currentWeekNumber(plans), workouts, memories, healthBreak })
  }, [profile.id])
  const load = useCallback(async () => {
    setError('')
    try {
      const rows = await getChatMessages(profile.id, { limit: PAGE_SIZE })
      setMessages(rows)
      setHasMore(rows.length >= PAGE_SIZE)
    } catch (err) {
      setError(friendlyError(err))
    }
  }, [profile.id])
  useEffect(() => { load() }, [load])
  useFocusEffect(useCallback(() => { loadCtx().catch(() => {}) }, [loadCtx]))

  const loadEarlier = async () => {
    if (loadingEarlier || !messages?.length) return
    setLoadingEarlier(true)
    try {
      const older = await getChatMessages(profile.id, { limit: PAGE_SIZE, before: messages[0].created_at })
      setMessages((m) => [...older, ...m])
      setHasMore(older.length >= PAGE_SIZE)
    } catch (err) {
      setError(friendlyError(err))
    }
    setLoadingEarlier(false)
  }

  const errorBubble = (err, unsaved = false) => ({ id: `tmp-err-${Date.now()}`, role: 'assistant', content: neutral(friendlyAiMessage(err)), error: true, unsaved })

  const answer = async (history, content) => {
    setThinking(true)
    try {
      const reply = await askCoach({ profile, ...ctx, history: history.map((m) => ({ role: m.role, content: m.content, error: m.error })) })
      const saved = await addChatMessage(profile.id, 'assistant', reply.trim())
      setMessages((m) => [...m, saved])
      AccessibilityInfo.announceForAccessibility(reply.trim())
      // Not awaited: the runner never waits for the coach's notes, nor sees them fail.
      extractMemories({ userMessage: content, coachReply: reply, existing: ctx.memories })
        .then(async (facts) => {
          if (!facts.length) return
          const rows = await saveExtractedMemories(profile.id, facts)
          setCtx((c) => ({ ...c, memories: [...rows, ...c.memories] }))
        })
        .catch(() => {})
    } catch (err) {
      setMessages((m) => [...m, errorBubble(err)])
    } finally {
      setThinking(false)
      refreshAccess().catch(() => {}) // today's count
    }
  }
  const store = async (content) => {
    try {
      await addChatMessage(profile.id, 'user', content)
      return true
    } catch (err) {
      setMessages((m) => [...m, errorBubble(err, true)])
      return false
    }
  }
  const send = async (text) => {
    const content = text.trim()
    if (!content || thinking) return
    setError('')
    const history = [...messages.filter((m) => !m.error), { role: 'user', content, id: `tmp-${Date.now()}` }]
    setMessages(history)
    if (await store(content)) await answer(history, content)
  }
  const retry = async () => {
    if (thinking) return
    const unsaved = messages.some((m) => m.error && m.unsaved)
    const history = messages.filter((m) => !m.error)
    const last = [...history].reverse().find((m) => m.role === 'user')
    setMessages(history)
    if (last && (!unsaved || (await store(last.content)))) answer(history, last.content)
  }
  const clear = async () => {
    setClearing('busy')
    try {
      await deleteChatMessages(profile.id)
      setMessages([])
      setHasMore(false)
    } catch (err) {
      setError(friendlyError(err))
    }
    setClearing(null)
  }
  const hide = (id) => setHidden((list) => {
    const next = [...list, String(id)].slice(-200)
    note.set(hiddenKey, next.join(','))
    return next
  })

  const left = chatLeft(access)
  const closed = left === 0
  const data = useMemo(() => [...(messages ?? [])].reverse(), [messages])
  const empty = messages !== null && messages.length === 0

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-canvas">
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View className="min-h-[60px] flex-row items-center gap-3 border-b border-surface-line px-5 pb-2 pt-1">
          <Logo size={36} />
          <View className="flex-1">
            <Title className="text-2xl leading-[26px]">{t.chat.title}</Title>
            {left !== null && <Text className="text-sm text-zinc-400">{t.chat.leftHeader(left)}</Text>}
          </View>
          {messages?.length > 0 && (
            <Pressable onPress={() => setClearing('ask')} accessibilityRole="button" accessibilityLabel={t.chat.clear} className="-mr-3 h-12 w-12 items-center justify-center active:opacity-60">
              <Icon name="Trash" size={20} color={colors.zinc[400]} />
            </Pressable>
          )}
        </View>

        {messages === null ? (
          <View className="flex-1 justify-end gap-4 px-5 pb-5">
            {error ? <><ErrorText>{error}</ErrorText><Button title={t.auth.retry} onPress={load} /></> : <><Skeleton className="h-16 w-4/5" /><Skeleton className="h-10 w-1/2 self-end" /><Skeleton className="h-20 w-4/5" /></>}
          </View>
        ) : empty ? (
          <Screen edges={[]} contentClassName="flex-grow">
            <Text className="mt-3 text-lg leading-relaxed text-zinc-100">{t.chat.greeting(profile.name?.split(' ')[0])}</Text>
            <View className="mt-6 gap-2">{t.chat.suggestions.map((s) => <Option key={s} title={s} onPress={() => !closed && send(s)} />)}</View>
            <Text className="mt-6 text-sm leading-relaxed text-zinc-400">{t.mobile.health}</Text>
          </Screen>
        ) : (
          <FlatList
            style={{ flex: 1 }}
            inverted
            data={data}
            keyExtractor={(m) => String(m.id)}
            renderItem={({ item }) => <Bubble message={item} hidden={hidden.includes(String(item.id))} onRetry={retry} onReport={setReporting} />}
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 14 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            ListHeaderComponent={thinking || error ? (
              <View>
                {thinking && <View className="flex-row items-center gap-3 py-2" accessible accessibilityLiveRegion="polite" accessibilityLabel={t.common.thinking}><Spinner /><Text className="text-zinc-400">{t.common.thinking}</Text></View>}
                <ErrorText>{error}</ErrorText>
              </View>
            ) : null}
            ListFooterComponent={hasMore ? <LinkText tone="plain" className="self-center" onPress={loadEarlier} disabled={loadingEarlier}>{loadingEarlier ? t.chat.loading : t.chat.loadEarlier}</LinkText> : null}
          />
        )}

        {left !== null && left <= 3 && (
          <Text className="border-t border-surface-line px-5 pt-3 text-sm leading-relaxed text-zinc-300" accessibilityLiveRegion="polite">
            {neutral(closed ? t.billing.limits.chatDone : t.billing.limits.chatLeft(left))}
          </Text>
        )}
        <Composer onSend={send} busy={thinking || messages === null} closed={closed} />
      </KeyboardAvoidingView>

      {clearing && (
        <Sheet title={t.chat.clearTitle} onClose={() => setClearing(null)} busy={clearing === 'busy'}>
          <View className="gap-4">
            <Text className="leading-relaxed text-zinc-300">{t.chat.clearBody}</Text>
            <Text className="leading-relaxed text-zinc-300"><Text className="font-semibold text-zinc-100">{t.chat.clearKeepsMemoryStrong}</Text> {t.chat.clearKeepsMemory}</Text>
            <Button variant="danger" icon="Trash" title={t.chat.clearConfirm} onPress={clear} busy={clearing === 'busy'} />
          </View>
        </Sheet>
      )}
      {reporting && <ReportSheet place="chat" text={reporting.content} onHide={() => hide(reporting.id)} onClose={() => setReporting(null)} />}
    </SafeAreaView>
  )
}

const Bubble = memo(function Bubble({ message: m, hidden, onRetry, onReport }) {
  if (m.role === 'user') {
    return <View className="max-w-[85%] self-end rounded-card rounded-br-md bg-surface-raised px-4 py-2.5"><Text selectable className="text-base leading-relaxed text-zinc-50">{m.content}</Text></View>
  }
  if (hidden) return <Text className="text-sm text-zinc-500">{t.mobile.report.hidden}</Text>
  return (
    <View>
      <Text selectable className="text-base leading-relaxed text-zinc-100">{m.content}</Text>
      {m.error ? <LinkText onPress={onRetry}>{t.chat.retry}</LinkText> : (
        <Pressable onPress={() => onReport(m)} accessibilityRole="button" className="min-h-[44px] justify-center self-start active:opacity-60">
          <Text className="text-sm text-zinc-400">{t.mobile.report.action}</Text>
        </Pressable>
      )}
    </View>
  )
})

/** The text lives here, so a keystroke does not draw the whole conversation again. */
const Composer = memo(function Composer({ onSend, busy, closed }) {
  const [text, setText] = useState('')
  const input = useRef(null)
  const ready = Boolean(text.trim()) && !busy && !closed
  const send = () => {
    if (!ready) return
    onSend(text)
    setText('')
  }
  return (
    <View className="border-t border-surface-line bg-canvas px-4 pb-2 pt-3">
      <View className="flex-row items-end gap-2">
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          editable={!closed}
          multiline
          {...(Platform.OS === 'web' ? { rows: 1 } : {})}
          maxLength={MAX_CHARS}
          placeholder={t.chat.placeholder}
          accessibilityLabel={t.chat.placeholder}
          placeholderTextColor={colors.zinc[400]}
          selectionColor={colors.primary}
          keyboardAppearance="dark"
          maxFontSizeMultiplier={1.6}
          className={`max-h-[150px] min-h-[48px] flex-1 rounded-[24px] border border-surface-line bg-surface-raised px-4 py-3 text-base text-zinc-100 ${closed ? 'opacity-40' : ''}`}
          style={{ fontFamily: FONTS.regular, outlineStyle: 'none', textAlignVertical: 'center' }}
        />
        <Pressable onPress={send} disabled={!ready} accessibilityRole="button" accessibilityLabel={t.chat.send} accessibilityState={{ disabled: !ready }} className={`h-12 w-12 items-center justify-center rounded-full bg-primary active:bg-primary-light ${ready ? '' : 'opacity-40'}`}>
          <Icon name="PaperPlaneRight" size={20} color={colors.canvas} />
        </Pressable>
      </View>
      {text.length > MAX_CHARS - 150 && <Text className="mt-1 text-right text-xs text-zinc-400">{MAX_CHARS - text.length}</Text>}
      <Text className="mt-2 text-center text-xs text-zinc-400">{t.legal.aiNotice}</Text>
    </View>
  )
})
