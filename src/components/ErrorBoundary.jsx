import { Component } from 'react'
import { t } from '../core/strings'

/**
 * A render error anywhere used to leave a blank screen (AUDIT U10). This
 * shows a short message and "Poskusi znova" (reloads the page; nothing the
 * runner saved is lost, it is all on the server).
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    console.error('[runko] render error', error, info?.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex min-h-[100dvh] flex-col items-center justify-center px-6 text-center">
        <p className="max-w-sm text-sm leading-relaxed text-zinc-300">{t.errors.renderFailed}</p>
        <button onClick={() => window.location.reload()} className="btn-primary mt-6">
          {t.auth.retry}
        </button>
        <a href="/" className="mt-4 text-xs text-zinc-400 underline underline-offset-4 hover:text-zinc-200">
          {t.errors.backHome}
        </a>
      </div>
    )
  }
}
