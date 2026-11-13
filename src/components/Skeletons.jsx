import { t } from '../core/strings'

/** Loading shapes that match the screens they stand in for (AUDIT V7). */

export function ChatSkeleton() {
  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] max-w-2xl flex-col md:h-[100dvh]" aria-busy="true" aria-label={t.common.loading}>
      <div className="flex items-center gap-3 border-b border-surface-line px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <div className="skeleton h-10 w-10" />
        <div className="skeleton h-4 w-24" />
      </div>
      <div className="flex-1 space-y-3 px-4 py-5 sm:px-6">
        <div className="skeleton h-16 w-3/4 rounded-card" />
        <div className="ml-auto skeleton h-10 w-1/2 rounded-card" />
        <div className="skeleton h-24 w-4/5 rounded-card" />
        <div className="ml-auto skeleton h-10 w-2/5 rounded-card" />
      </div>
      <div className="border-t border-surface-line px-4 py-3 sm:px-6">
        <div className="skeleton h-12" />
      </div>
    </div>
  )
}

export function PlanSkeleton() {
  return (
    <main className="mx-auto max-w-2xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6" aria-busy="true" aria-label={t.common.loading}>
      <div className="skeleton h-8 w-48" />
      <div className="skeleton mt-3 h-4 w-64" />
      <div className="skeleton mt-6 h-28 rounded-card" />
      <div className="skeleton mt-4 h-48 rounded-card" />
      <div className="mt-4 space-y-2.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-16 rounded-card" />
        ))}
      </div>
    </main>
  )
}
