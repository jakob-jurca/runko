import { useEffect, useMemo, useState } from 'react'
import { Modal, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { momentFor } from '../../src/core/moment'
import { formatPace } from '../../src/core/coach-prompt'
import { paceOf } from '../../src/core/run-history'
import { t, metres } from '../../src/core/strings'
import { buzz, clock, useTravel } from '../lib/feel'
import { legOf, legShare } from '../lib/leg'
import { LegRidge } from './Climb'
import { ReminderAsk } from './ReminderForm'
import ShareSheet from './ShareSheet'
import { Button, LinkText, Text, Title } from './ui'

const M = t.moment
const BIG = new Set(['finish', 'firstRun', 'back', 'place', 'time', 'firstKm', 'weeks'])
const km = (n) => String(Math.round(Number(n) * 100) / 100).replace('.', ',')

/** The words for a moment; a different one each time where there are several. */
export function momentWords(moment, runs) {
  const list = M.kinds[moment.kind]
  const pick = list[runs % list.length]
  return { title: pick.title(moment.data), body: pick.body(moment.data) }
}

/** What a run was worth, right after it: height rising, one thing that made this run its own, what comes next. */
export function MomentBody({ before, after, run, next = null, userId, knownKm = 0, children }) {
  const moment = useMemo(() => momentFor({ before, after, run, knownKm }), [before, after, run, knownKm])
  const words = momentWords(moment, after.runs)
  const [sharing, setSharing] = useState(false)
  const arrived = after.places.length > before.places.length
  const shown = useTravel(before.height, after.height, { ms: 1500, delay: 350 })
  // Arriving: the dot walks to the flag instead of jumping to the next leg.
  const leg = arrived ? { index: after.places.length - 1, share: legShare(shown, after.places.length - 1) } : legOf(shown)

  useEffect(() => {
    const timer = setTimeout(() => buzz(BIG.has(moment.kind) ? 'big' : 'done'), 350)
    return () => clearTimeout(timer)
  }, [moment.kind])

  return (
    <>
      <View className="flex-row items-baseline gap-3" accessible accessibilityLabel={`${metres(after.height)} m${moment.gained > 0 ? `, +${moment.gained} m` : ''}`}>
        <Text className="display text-2xl text-zinc-300">{metres(Math.round(shown))} m</Text>
        {moment.gained > 0 && <Text className="display text-2xl text-primary-light">+{moment.gained} m</Text>}
      </View>
      <LegRidge share={leg.share} index={leg.index} height={132} bleed={20} />
      <Title className="mt-7">{words.title}</Title>
      <Text className="mt-4 leading-relaxed text-zinc-200">{words.body}</Text>
      {moment.over && <Text className="mt-3 leading-relaxed text-zinc-300">{M.over}</Text>}
      <View className="mt-6 flex-row flex-wrap gap-x-6 gap-y-1 border-t border-surface-line pt-5">
        <Text className="display text-2xl text-zinc-50">{km(run.distance)} km</Text>
        {Number(run.duration) > 0 && <Text className="display text-2xl text-zinc-50">{clock(run.duration)}</Text>}
        {paceOf(run) && <Text className="display text-2xl text-zinc-400">{t.history.pace(formatPace(paceOf(run)))}</Text>}
      </View>
      {moment.facts.map((f) => <Text key={f.kind} className="mt-2 leading-relaxed text-zinc-300">{M.facts[f.kind](f.data)}</Text>)}
      {next && <Text className="mt-3 leading-relaxed text-zinc-300">{next}</Text>}
      {children}
      <LinkText tone="plain" icon="ShareNetwork" className="mt-2" onPress={() => setSharing(true)}>{t.share.open}</LinkText>
      {sharing && <ShareSheet run={run} height={after.height} title={words.title} userId={userId} onClose={() => setSharing(false)} />}
    </>
  )
}

/** The moment as a full screen over Today (after "Opravljeno kot načrtovano"). */
export default function MomentScreen({ onClose, ...props }) {
  const insets = useSafeAreaInsets()
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 bg-canvas" accessibilityViewIsModal>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 24, paddingHorizontal: 20, paddingBottom: 24, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <MomentBody {...props} />
          <ReminderAsk userId={props.userId} />
        </ScrollView>
        <View className="border-t border-surface-line bg-canvas px-5 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
          <Button title={M.continue} onPress={onClose} />
        </View>
      </View>
    </Modal>
  )
}
