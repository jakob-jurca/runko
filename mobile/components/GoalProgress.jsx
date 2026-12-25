import { View } from 'react-native'
import { t } from '../../src/core/strings'
import { formatTrialTime, blockSummary } from '../../src/core/goal-progress'
import { adjustmentText } from '../../src/core/planning/goals'
import { Option, Text, Title } from './ui'

const G = t.goals

function Bar({ percent }) {
  return (
    <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-raised" accessible={false}>
      <View className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
    </View>
  )
}

function Figure({ label, value, hint }) {
  return (
    <View className="flex-1">
      <Text className="text-sm text-zinc-400">{label}</Text>
      <Text className="display mt-0.5 text-3xl leading-[34px] text-zinc-50">{value}</Text>
      {hint && <Text className="mt-0.5 text-sm text-zinc-400">{hint}</Text>}
    </View>
  )
}

function TimeTrial({ metric }) {
  const T = G.trial
  const { first: a, last: b, changeMinutes: change } = metric
  return (
    <View>
      <Text className="text-sm font-semibold text-zinc-200">{T.title}</Text>
      <View className="mt-3 flex-row gap-4">
        <Figure label={T.first} value={a?.result ? formatTrialTime(a.result.minutes) : '-'} hint={a && !a.result ? T.notYet : null} />
        {b && <Figure label={T.last} value={b.result ? formatTrialTime(b.result.minutes) : '-'} hint={b.result ? null : T.planned(b.week)} />}
      </View>
      {change !== null && (
        <Text className="mt-3 text-sm text-primary-light">{Math.abs(change) < 1 / 60 ? T.same : T.change(change < 0, formatTrialTime(Math.abs(change)))}</Text>
      )}
    </View>
  )
}

function LongestRun({ metric }) {
  const L = G.longest
  const { startMinutes: start, bestMinutes: best, targetMinutes: target } = metric
  const span = target && target > start ? target - start : 0
  return (
    <View>
      <Text className="text-sm font-semibold text-zinc-200">{L.title}</Text>
      {best > 0 ? (
        <>
          <Text className="display mt-2 text-3xl leading-[34px] text-zinc-50">{L.minutes(best)}</Text>
          <Text className="mt-0.5 text-sm text-zinc-400">{L.start(start)}{target ? `, ${L.target(target)}` : ''}</Text>
          {span > 0 && <Bar percent={((best - start) / span) * 100} />}
        </>
      ) : <Text className="mt-2 text-sm text-zinc-400">{L.none}</Text>}
    </View>
  )
}

function Completion({ metric }) {
  const C = G.completion
  return (
    <View>
      <Text className="text-sm font-semibold text-zinc-200">{C.title}</Text>
      {metric.planned > 0 ? (
        <>
          <Text className="display mt-2 text-3xl leading-[34px] text-zinc-50">{C.of(metric.done, metric.planned)}</Text>
          <Bar percent={metric.percent} />
        </>
      ) : <Text className="mt-2 text-sm text-zinc-400">{C.none}</Text>}
    </View>
  )
}

const METRICS = { time_trial: TimeTrial, longest_run: LongestRun, completion: Completion }

/** A goal block's progress on its own metric (and the secondary goal's). */
export function GoalProgressCard({ progress }) {
  const { goal } = progress
  return (
    <View className="mt-8 border-t border-surface-line pt-5">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text accessibilityRole="header" className="display text-2xl text-zinc-50">{G.items[goal.main].label}</Text>
        <Text className="text-sm text-zinc-400">{G.blockWeek(progress.week, progress.totalWeeks)}</Text>
      </View>
      <View className="mt-4 gap-6">
        {progress.metrics.map((m) => {
          const Metric = METRICS[m.kind]
          return <Metric key={m.kind} metric={m} />
        })}
      </View>
      {goal.adjustments?.length > 0 && (
        <View className="mt-4 gap-1 border-t border-surface-line pt-3">
          {goal.adjustments.map((a) => <Text key={a.id} className="text-sm leading-relaxed text-zinc-400">{adjustmentText(a)}</Text>)}
        </View>
      )}
    </View>
  )
}

function NextChoice({ ids, onNext }) {
  const N = G.next
  const all = {
    recover: { label: G.raceEnd.recover, hint: G.raceEnd.recoverHint },
    repeat: { label: N.repeat, hint: N.repeatHint },
    race: { label: N.race, hint: N.raceHint },
    switch: { label: N.switch, hint: N.switchHint },
  }
  return (
    <>
      <Text accessibilityRole="header" className="display mt-7 text-2xl text-zinc-50">{N.title}</Text>
      <View className="mt-3 gap-2">
        {ids.map((id) => <Option key={id} title={all[id].label} desc={all[id].hint} onPress={() => onNext(id)} />)}
      </View>
    </>
  )
}

/** A race plan that has ended: what was run, and what next. */
export function RaceEndCard({ runs, km, onNext }) {
  return (
    <View className="mt-6">
      <Title>{G.raceEnd.title}</Title>
      <Text className="mt-4 leading-relaxed text-zinc-300">{G.raceEnd.summary(runs, km)}</Text>
      <NextChoice ids={['recover', 'race', 'switch']} onNext={onNext} />
    </View>
  )
}

/** The last week of the block: how it went, and where to go next. */
export function BlockEndCard({ progress, onNext }) {
  return (
    <View className="mt-6">
      <Text className="text-zinc-400">{G.endTitle}</Text>
      <Title className="mt-1">{G.endSummaryTitle}</Title>
      <View className="mt-4 gap-1.5">
        {blockSummary(progress).map((line) => <Text key={line} className="leading-relaxed text-zinc-300">{line}</Text>)}
      </View>
      <NextChoice ids={['repeat', 'switch', 'race']} onNext={onNext} />
    </View>
  )
}
