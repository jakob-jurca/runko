import { memo, useState } from 'react'
import { PaperPlaneRight } from '@phosphor-icons/react'
import { t } from '../core/strings'

/**
 * The chat input. Its text lives here, not in Chat (AUDIT P12): a keystroke
 * re-renders this form only, not every message bubble above it.
 */
function ChatComposer({ onSend, busy, closed }) {
  const [text, setText] = useState('')
  const submit = (e) => {
    e.preventDefault()
    const content = text.trim()
    if (!content || busy || closed) return
    setText('')
    onSend(content)
  }
  return (
    <form onSubmit={submit} className="flex items-center gap-2 border-t border-surface-line bg-canvas px-4 py-3 sm:px-6">
      <label htmlFor="chat-input" className="sr-only">
        {t.chat.placeholder}
      </label>
      <input
        id="chat-input"
        className="input min-h-[48px] flex-1 rounded-full px-5"
        placeholder={t.chat.placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        enterKeyHint="send"
        disabled={closed}
      />
      <button
        type="submit"
        disabled={!text.trim() || busy || closed}
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-dark active:scale-95 disabled:bg-surface-raised disabled:text-zinc-600"
        aria-label={t.chat.send}
      >
        <PaperPlaneRight size={20} weight="fill" />
      </button>
    </form>
  )
}

export default memo(ChatComposer)
