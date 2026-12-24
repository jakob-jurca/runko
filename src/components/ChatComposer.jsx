import { memo, useLayoutEffect, useRef, useState } from 'react'
import { PaperPlaneRight } from '@phosphor-icons/react'
import { t } from '../core/strings'

/** Longest message a runner can type (AUDIT U13). */
export const CHAT_MAX_CHARS = 1000

/**
 * The chat input. Its text lives here, not in Chat (AUDIT P12): a keystroke
 * re-renders this form only, not every message bubble above it.
 *
 * A textarea that grows with the text up to about six lines (U13). Enter
 * sends, Shift+Enter makes a new line; on a phone the keyboard's return key
 * makes a new line and the button sends.
 */
function ChatComposer({ onSend, busy, closed }) {
  const [text, setText] = useState('')
  const ref = useRef(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [text])

  const send = () => {
    const content = text.trim()
    if (!content || busy || closed) return
    setText('')
    onSend(content)
  }
  const left = CHAT_MAX_CHARS - text.length

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
      className="flex items-end gap-2 border-t border-surface-line bg-canvas px-4 py-3 sm:px-6"
    >
      <label htmlFor="chat-input" className="sr-only">
        {t.chat.placeholder}
      </label>
      <div className="relative min-w-0 flex-1">
        <textarea
          id="chat-input"
          ref={ref}
          rows={1}
          maxLength={CHAT_MAX_CHARS}
          className="input min-h-[48px] w-full resize-none rounded-xl px-4 py-3 leading-relaxed"
          placeholder={t.chat.placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            const coarse = window.matchMedia?.('(pointer: coarse)').matches
            if (e.key === 'Enter' && !e.shiftKey && !coarse) {
              e.preventDefault()
              send()
            }
          }}
          enterKeyHint="send"
          disabled={closed}
        />
        {left <= 100 && (
          <span className="pointer-events-none absolute bottom-1.5 right-4 font-mono text-xs text-zinc-400" aria-live="polite">
            {left}
          </span>
        )}
      </div>
      <button
        type="submit"
        disabled={!text.trim() || busy || closed}
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-canvas transition hover:bg-primary-light active:scale-95 disabled:bg-surface-raised disabled:text-zinc-600"
        aria-label={t.chat.send}
      >
        <PaperPlaneRight size={20} weight="fill" />
      </button>
    </form>
  )
}

export default memo(ChatComposer)
