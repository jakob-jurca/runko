/**
 * The frame for the screens before the app: login, new password, terms, the
 * age stop. The logo's ridge runs across the top as a route; the title and
 * the form sit under it. On a wide screen the route takes the other half.
 */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <main className="min-h-[100dvh] lg:grid lg:grid-cols-[1fr_1.15fr]">
      <div className="mx-auto flex w-full max-w-md flex-col px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] lg:justify-center lg:py-16">
        <p className="flex items-center gap-2.5">
          <img src="/runko.svg" alt="" className="h-10 w-10" />
          <span className="display text-2xl">Runko</span>
        </p>
        <Route className="mt-8 h-24 lg:hidden" />
        <div className="mt-8 animate-fade-up">
          <h1 className="text-5xl leading-[0.95]">{title}</h1>
          {subtitle && <p className="mt-3 max-w-[42ch] leading-relaxed text-zinc-300">{subtitle}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </div>
      <div className="hidden items-end overflow-hidden bg-surface lg:flex">
        <Route className="h-[70%]" />
      </div>
    </main>
  )
}

function Route({ className }) {
  const line = 'M0,78 L34,70 L58,74 L92,52 L116,60 L150,38 L172,50 L214,20 L240,44 L262,30 L300,66 L340,54 L400,72'
  return (
    <svg viewBox="0 0 400 100" preserveAspectRatio="none" className={`-mx-6 block w-[calc(100%+3rem)] lg:mx-0 lg:w-full ${className}`} aria-hidden>
      <path d={`${line} L400,100 L0,100 Z`} fill="#F97316" fillOpacity="0.12" />
      <path d={line} fill="none" stroke="#F97316" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
