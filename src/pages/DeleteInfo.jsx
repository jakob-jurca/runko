import { Link } from 'react-router-dom'
import { t } from '../core/strings'
import { OPERATOR } from '../core/operator'
import { useAuth } from '../context/AuthContext'

const SUPPORT_EMAIL = OPERATOR.supportEmail

/**
 * /izbris-racuna: how to delete an account without the phone app. Public:
 * Google Play links to this page (account deletion policy).
 */
export default function DeleteInfo() {
  const { session } = useAuth()
  const D = t.deletion
  const parts = [[D.appTitle, D.appBody], [D.forgotTitle, D.forgotBody], [D.whatTitle, D.whatBody], [D.partTitle, D.partBody]]
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="mt-4 text-5xl leading-[0.95]">{D.title}</h1>
      <p className="mt-4 max-w-[65ch] leading-relaxed text-zinc-300">{D.intro}</p>
      <section className="mt-8">
        <h2 className="display text-2xl">{D.webTitle}</h2>
        <p className="mt-2 max-w-[65ch] leading-relaxed text-zinc-300">{D.webBody}</p>
        <Link to={session ? '/settings' : '/auth'} className="btn-primary mt-5 inline-flex">
          {session ? D.openSettings : D.signIn}
        </Link>
      </section>
      <div className="mt-8 space-y-6">
        {parts.map(([title, body]) => (
          <section key={title}>
            <h2 className="display text-2xl">{title}</h2>
            <p className="mt-2 max-w-[65ch] leading-relaxed text-zinc-300">{body}</p>
          </section>
        ))}
      </div>
      {SUPPORT_EMAIL && <p className="mt-8 leading-relaxed text-zinc-300">{D.contact(SUPPORT_EMAIL)}</p>}
      <p className="mt-10 text-sm text-zinc-400">
        <Link to="/zasebnost" className="underline underline-offset-4 hover:text-zinc-200">{t.legal.privacy}</Link>
      </p>
    </main>
  )
}
