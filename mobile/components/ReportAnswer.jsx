import { useState } from 'react'
import { Linking, View } from 'react-native'
import Constants from 'expo-constants'
import { t } from '../../src/core/strings'
import { SUPPORT_EMAIL } from '../lib/config'
import { REASONS, reportUrl } from '../lib/report'
import Sheet from './Sheet'
import { Button, Chips, ErrorText, LinkText, Text } from './ui'

const R = t.mobile.report

/** The question and the prefilled e-mail. The answer can be hidden at once, with or without a report. */
export function ReportSheet({ text, onHide, onClose }) {
  const [reason, setReason] = useState(null)
  const [error, setError] = useState('')
  const send = async () => {
    setError('')
    if (!SUPPORT_EMAIL) return setError(R.noAddress)
    try {
      await Linking.openURL(reportUrl({ to: SUPPORT_EMAIL, reason, text, version: Constants.expoConfig?.version }))
      onHide?.()
      onClose()
    } catch {
      setError(`${R.noMail} ${R.writeTo(SUPPORT_EMAIL)}`)
    }
  }
  return (
    <Sheet title={R.title} onClose={onClose}>
      <View className="gap-5">
        <Chips label={R.title} value={reason} onChange={setReason} options={REASONS.map((k) => ({ value: k, label: R.reasons[k] }))} />
        <Text className="leading-relaxed text-zinc-300">{R.body}</Text>
        <ErrorText>{error}</ErrorText>
        <Button title={R.send} onPress={send} disabled={!reason} />
        {onHide && <Button variant="ghost" title={R.hide} onPress={() => { onHide(); onClose() }} />}
      </View>
    </Sheet>
  )
}

/** The quiet link under every text the AI wrote. */
export default function ReportAnswer({ text, onHide, className = '' }) {
  const [open, setOpen] = useState(false)
  if (!text) return null
  return (
    <>
      <LinkText tone="plain" className={className} onPress={() => setOpen(true)}>{R.action}</LinkText>
      {open && <ReportSheet text={text} onHide={onHide} onClose={() => setOpen(false)} />}
    </>
  )
}
