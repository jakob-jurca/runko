import { useState } from 'react'
import { UserPlus } from '@phosphor-icons/react'
import { t } from '../core/strings'

const S = t.share

/** Sends one plain sentence to a friend the runner picks. No link, no account, no data. */
export default function InviteLink({ when, size }) {
  const [copied, setCopied] = useState(false)
  const text = S.inviteText(when, size)
  const invite = async () => {
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setCopied(true)
      }
    } catch {
      /* closed without sending */
    }
  }
  return (
    <button type="button" onClick={invite} className="link !text-zinc-300">
      <UserPlus size={18} aria-hidden /> {copied ? S.copied : S.invite}
    </button>
  )
}
