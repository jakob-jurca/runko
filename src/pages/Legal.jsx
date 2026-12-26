import { Link, useNavigate } from 'react-router-dom'
import { t } from '../core/strings'
import { LEGAL_VERSION } from '../core/legal'
import { useAiProvider } from '../web/useAiProvider'

/**
 * /zasebnost and /pogoji — public, readable signed in or out. Both texts are
 * DRAFTS for legal review and say so at the top.
 */
export default function Legal({ doc }) {
  const navigate = useNavigate()
  useAiProvider()
  const sections = doc === 'privacy' ? t.legal.privacyDoc : t.legal.termsDoc
  const title = doc === 'privacy' ? t.legal.privacy : t.legal.terms
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
        className="block min-h-[44px] text-sm text-zinc-400 transition hover:text-zinc-200"
      >
        {t.legal.back}
      </button>
      {t.legal.draftBadge && <p className="mt-4 text-sm font-semibold text-primary-light">{t.legal.draftBadge}</p>}
      <h1 className="mt-4 text-5xl leading-[0.95]">{title}</h1>
      <p className="mt-2 text-sm text-zinc-400">{t.legal.updated(LEGAL_VERSION)}</p>
      {t.legal.draftNote && <p className="mt-4 text-sm leading-relaxed text-zinc-300">{t.legal.draftNote}</p>}
      <div className="mt-8 space-y-6">
        {sections.map(([heading, ...paragraphs]) => (
          <section key={heading}>
            <h2 className="display text-2xl">{heading}</h2>
            {paragraphs.map((p) => (
              <p key={p} className="mt-2 max-w-[65ch] leading-relaxed text-zinc-300">{p}</p>
            ))}
          </section>
        ))}
      </div>
      <p className="mt-10 text-sm text-zinc-400">
        <Link to={doc === 'privacy' ? '/pogoji' : '/zasebnost'} className="underline underline-offset-4 hover:text-zinc-200">
          {doc === 'privacy' ? t.legal.terms : t.legal.privacy}
        </Link>
      </p>
    </main>
  )
}
