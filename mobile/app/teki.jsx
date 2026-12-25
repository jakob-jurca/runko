import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../context/AuthContext'
import { getWorkouts, updateWorkout, deleteWorkout } from '../../src/core/db'
import { groupByWeek, paceOf } from '../../src/core/run-history'
import { weekdayDateSl, dayMonthShortSl, todayISO } from '../../src/core/dates'
import { formatPace } from '../../src/core/coach-prompt'
import { friendlyError } from '../../src/core/errors'
import { t } from '../../src/core/strings'
import DateField from '../components/DateField'
import { EffortScale, UnitInput } from '../components/Fields'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import { BackHeader, Button, ErrorText, Input, Label, LinkText, Notice, Screen, Skeleton, StatusText, Text } from '../components/ui'
import { withCopy } from '../lib/offline'
import { colors } from '../lib/theme'

const PAGE = 100
const H = t.history

/** Every logged run, by week with totals, and the place to correct or delete one. */
export default function History() {
  const { profile } = useAuth()
  const router = useRouter()
  const [runs, setRuns] = useState(null)
  const [stale, setStale] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      await withCopy(profile.id, 'runs', () => getWorkouts(profile.id, { limit }), (value, old) => {
        setRuns(value)
        setStale(old)
      })
    } catch (err) {
      setError(friendlyError(err))
    }
  }, [profile.id, limit])
  useEffect(() => { load() }, [load])
  const weeks = useMemo(() => groupByWeek(runs ?? []), [runs])

  return (
    <Screen edges={['top', 'bottom']} onRefresh={load}>
      <BackHeader title={H.title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <StatusText className="text-primary-light">{notice}</StatusText>
      {stale && <Notice icon="WifiSlash">{t.mobile.offline}</Notice>}
      {error ? <View className="mt-3 gap-4"><ErrorText>{error}</ErrorText>{!runs && <Button title={t.auth.retry} onPress={load} />}</View> : null}
      {!runs && !error && <View accessible accessibilityLabel={t.common.loading} className="mt-3 gap-3"><Skeleton className="h-6 w-40" /><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /></View>}
      {runs && !weeks.length && (
        <View className="mt-2">
          <Text className="leading-relaxed text-zinc-300">{H.empty}</Text>
          <Button className="mt-5" title={t.nav.log} onPress={() => router.navigate('/log')} />
        </View>
      )}
      {weeks.map((w) => (
        <View key={w.weekStart} className="mt-5">
          <View className="flex-row items-baseline justify-between gap-3">
            <Text accessibilityRole="header" className="display text-xl text-zinc-50">{H.weekOf(dayMonthShortSl(w.weekStart))}</Text>
            <Text className="text-sm text-zinc-400">{H.weekTotals(w.km, w.count)}</Text>
          </View>
          <View className="mt-2 border-t border-surface-line">{w.runs.map((run) => <Row key={run.id} run={run} disabled={stale} onPress={() => { setEditing(run); setNotice('') }} />)}</View>
        </View>
      ))}
      {runs && !stale && runs.length >= limit && <Button className="mt-6" variant="ghost" title={H.loadMore} onPress={() => setLimit((l) => l + PAGE)} />}
      {editing && (
        <RunEditor
          run={editing}
          userId={profile.id}
          onClose={() => setEditing(null)}
          onSaved={(row) => {
            setRuns((rs) => rs.map((r) => (r.id === row.id ? row : r)).sort((a, b) => (a.date < b.date ? 1 : -1)))
            setEditing(null)
            setNotice(H.saved)
          }}
          onDeleted={(id) => {
            setRuns((rs) => rs.filter((r) => r.id !== id))
            setEditing(null)
            setNotice(H.deleted)
          }}
        />
      )}
    </Screen>
  )
}

function Row({ run, onPress, disabled }) {
  const ran = Number(run.distance) > 0
  const km = `${String(run.distance).replace('.', ',')} km`
  const more = [`${Math.round(run.duration)} min`, paceOf(run) && H.pace(formatPace(paceOf(run))), t.log.efforts[(run.effort || 3) - 1]?.label.toLowerCase()].filter(Boolean).join(', ')
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${H.edit}: ${weekdayDateSl(run.date)}, ${ran ? `${km}, ${more}` : H.missed}`} className="min-h-[64px] flex-row items-center gap-3 border-b border-surface-line py-3 active:opacity-60">
      <Text className="w-[88px] text-sm text-zinc-400">{weekdayDateSl(run.date)}</Text>
      <View className="flex-1">
        {ran ? <><Text className="font-semibold text-zinc-50">{km}</Text><Text className="text-sm text-zinc-400">{more}</Text></> : <Text className="text-zinc-400">{H.missed}</Text>}
      </View>
      {!disabled && <Icon name="PencilSimple" size={18} color={colors.zinc[400]} />}
    </Pressable>
  )
}

function RunEditor({ run, userId, onClose, onSaved, onDeleted }) {
  const [date, setDate] = useState(run.date)
  const [distance, setDistance] = useState(String(run.distance ?? ''))
  const [duration, setDuration] = useState(String(run.duration ?? ''))
  const [effort, setEffort] = useState(run.effort || 3)
  const [notes, setNotes] = useState(run.notes || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      onSaved(await updateWorkout(userId, run.id, { date, distance, duration, effort, notes }))
    } catch (err) {
      setError(err.userFacing ? err.message : friendlyError(err))
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await deleteWorkout(userId, run.id)
      onDeleted(run.id)
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
      setConfirm(false)
    }
  }
  return (
    <Sheet title={confirm ? H.deleteTitle : weekdayDateSl(run.date)} onClose={onClose} busy={busy}>
      {confirm ? (
        <View className="gap-5">
          <Text className="leading-relaxed text-zinc-300">{H.deleteBody}</Text>
          <Button variant="danger" icon="Trash" title={H.deleteConfirm} onPress={remove} busy={busy} />
          <Button variant="ghost" title={t.common.cancel} onPress={() => setConfirm(false)} disabled={busy} />
        </View>
      ) : (
        <View className="gap-5">
          <View className="flex-row gap-3">
            <UnitInput decimal className="flex-1" label={t.log.distanceLabel} unit="km" value={distance} onChange={setDistance} />
            <UnitInput decimal className="flex-1" label={t.log.durationLabel} unit="min" value={duration} onChange={setDuration} />
          </View>
          <DateField label={t.log.date} value={date} max={todayISO()} onChange={setDate} />
          <View><Label>{t.log.effort}</Label><EffortScale value={effort} onChange={setEffort} /></View>
          <Input label={t.log.notes} value={notes} onChangeText={setNotes} multiline maxLength={2000} textAlignVertical="top" />
          <ErrorText>{error}</ErrorText>
          <Button title={busy ? H.saving : H.save} onPress={save} busy={busy} />
          <LinkText tone="danger" icon="Trash" className="self-center" onPress={() => setConfirm(true)} disabled={busy}>{H.delete}</LinkText>
        </View>
      )}
    </Sheet>
  )
}
