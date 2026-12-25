import { useState } from 'react'
import { AccessibilityInfo, View } from 'react-native'
import { sendReport } from '../../src/core/reports'
import { REPORT_COMMENT_MAX, REPORT_REASONS } from '../../src/core/report-row'
import { t } from '../../src/core/strings'
import { useAuth } from '../context/AuthContext'
import { buzz } from '../lib/feel'
import Sheet from './Sheet'
import { Button, Chips, ErrorText, Input, LinkText, Text } from './ui'

const R = t.mobile.report

/**
 * One tap for the reason, one to send; words are optional. It stays in the
 * app, goes to our own database, and the answer disappears afterwards.
 *
 * @param {'chat'|'today'|'run'|'review'} place  where the answer stood
 */
export function ReportSheet({ text, place, onHide, onClose }) {
  const { session } = useAuth()
  const [reason, setReason] = useState(null)
  const [comment, setComment] = useState('')
  const [state, setState] = useState('open') // open | busy | sent
  const [error, setError] = useState('')

  const send = async () => {
    if (state !== 'open' || !reason) return
    setState('busy')
    setError('')
    try {
      await sendReport({ userId: session.user.id, place, reason, answer: text, comment })
      buzz('success')
      setState('sent')
      AccessibilityInfo.announceForAccessibility(`${R.sentTitle}. ${R.sent}`)
    } catch (err) {
      console.warn('[report] not sent:', err?.code ?? err?.message)
      setState('open')
      setError(err?.code === 'PT429' ? R.tooMany : R.failed)
    }
  }
  // Hiding removes the answer, and this sheet with it, so it waits for the thanks.
  const close = () => {
    onClose()
    if (state === 'sent') onHide?.()
  }

  if (state === 'sent') {
    return (
      <Sheet title={R.sentTitle} onClose={close}>
        <Text className="leading-relaxed text-zinc-300">{R.sent}</Text>
      </Sheet>
    )
  }
  return (
    <Sheet title={R.title} onClose={close} busy={state === 'busy'}>
      <View className="gap-5">
        <Chips label={R.title} value={reason} onChange={setReason} options={REPORT_REASONS.map((k) => ({ value: k, label: R.reasons[k] }))} />
        <Input label={R.comment} value={comment} onChangeText={setComment} maxLength={REPORT_COMMENT_MAX} multiline editable={state === 'open'} />
        <Text className="text-sm leading-relaxed text-zinc-400">{R.body}</Text>
        <ErrorText>{error}</ErrorText>
        <Button title={R.send} onPress={send} busy={state === 'busy'} disabled={!reason} />
        {onHide && state === 'open' && <Button variant="ghost" title={R.hide} onPress={() => { onHide(); onClose() }} />}
      </View>
    </Sheet>
  )
}

/** The quiet link under every text the AI wrote. */
export default function ReportAnswer({ text, place, onHide, className = '' }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  return (
    <>
      <LinkText tone="plain" className={className} onPress={() => setOpen(true)}>{R.action}</LinkText>
      {open && <ReportSheet text={text} place={place} onHide={onHide} onClose={() => setOpen(false)} />}
    </>
  )
}
