import { t } from '../core/strings'
import { buzz } from '../web/feel'

/** Effort 1-5 as a climb: each step is a taller bar, the words are underneath. */
export default function EffortScale({ value, onChange }) {
  const chosen = t.log.efforts.find((e) => e.v === value)
  return (
    <div>
      <div className="flex items-end gap-1.5" role="radiogroup" aria-label={t.log.effort}>
        {t.log.efforts.map((e) => (
          <button
            key={e.v}
            type="button"
            role="radio"
            aria-checked={value === e.v}
            aria-label={e.label}
            onClick={() => { buzz('tap'); onChange(e.v) }}
            className="group flex h-20 flex-1 items-end rounded-xl"
          >
            <span
              className={`w-full rounded-xl transition-colors ${e.v <= value ? 'bg-primary' : 'bg-surface-raised group-hover:bg-zinc-800'}`}
              style={{ height: `${28 + e.v * 14}%`, opacity: e.v <= value ? 0.4 + e.v * 0.12 : 1 }}
            />
          </button>
        ))}
      </div>
      <p className="mt-2 font-semibold text-zinc-100" aria-live="polite">{chosen?.label}</p>
    </div>
  )
}
