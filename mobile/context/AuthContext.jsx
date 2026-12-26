import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import * as Linking from 'expo-linking'
import { supabase } from '../../src/core/supabase'
import { getProfile, clearReadCache } from '../../src/core/db'
import { isDeadSessionError, signOutHere } from '../../src/core/auth-flows'
import { fetchAccess } from '../../src/core/subscription'
import { loadAiProvider } from '../../src/core/ai-provider-live'
import { parseAuthLink } from '../lib/auth-link'
import { aiChoice, setAiAllowed } from '../lib/consent'
import { gateFor } from '../lib/gate'
import { useAiProvider } from '../lib/use-ai-provider'
import { note, loadNotes, forgetNotes } from '../lib/notes'
import { isOffline, recall, remember } from '../lib/offline'
import { cancelReminders } from '../lib/notifications'
import { authStorage } from '../platform/storage'

/**
 * AuthContext (mobile): the session, the profile and the access, with the same
 * rules as the web's src/context/AuthContext.jsx, plus three things a phone
 * needs: links that open the app, a start without a connection from the last
 * saved copy, and the choice about AI processing.
 *
 * Password recovery: the emailed link gives a REAL session, so the app must
 * not let it in until the password is changed. The flag is written BEFORE the
 * session from the link is set and is kept on the phone, so a restart still
 * finds it. Cleared only on success, cancel or sign-out.
 */
const AuthContext = createContext(null)

const RECOVERY_KEY = 'runko_password_recovery'
const DRAFT_KEY = 'runko_onboarding_v1'
const LAST_USER_KEY = 'runko_last_user'

/** Where emailed links come back to: runko://… in a build. */
export const resetRedirectUrl = () => Linking.createURL('reset-password')
export const confirmRedirectUrl = () => Linking.createURL('auth')

const flagRecovery = (on) => (on ? note.set(RECOVERY_KEY, '1') : note.drop(RECOVERY_KEY))

/** Last resort for a sign-out the server could not be told about. */
async function dropStoredSession() {
  const key = supabase.auth.storageKey
  if (key) for (const k of [key, `${key}-user`, `${key}-code-verifier`]) await Promise.resolve(authStorage.removeItem(k)).catch(() => {})
}

/** Another account than last time: nothing of the previous runner stays on this phone. */
async function noteUser(userId) {
  if (!userId) return
  const previous = note.get(LAST_USER_KEY)
  if (previous && previous !== userId) {
    const recovering = note.get(RECOVERY_KEY)
    await forgetNotes()
    await cancelReminders()
    if (recovering) flagRecovery(true)
  }
  note.set(LAST_USER_KEY, userId)
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [booting, setBooting] = useState(true)
  const [recovery, setRecovery] = useState(false)
  // The profile and access with whose they are, so an account switch cannot
  // show the last runner's data for even one render.
  const [loaded, setLoaded] = useState({ userId: null, profile: null, access: null, stale: false })
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [sessionEnded, setSessionEnded] = useState(false)
  // A link that is waiting for a tap, or one that did not work.
  const [link, setLink] = useState(null)
  const [emailConfirmed, setEmailConfirmed] = useState(false)

  const handled = useRef(new Set())
  const askedToSignOut = useRef(false)
  const sessionRef = useRef(null)
  sessionRef.current = session

  const consumeLink = useCallback(async (url) => {
    const found = parseAuthLink(url)
    if (found.kind === null || handled.current.has(url)) return
    handled.current.add(url)
    if (found.kind === 'confirmed') return setEmailConfirmed(true)
    if (found.kind === 'error') {
      console.warn('[reset] Email link rejected:', found.errorCode)
      return setLink({ kind: 'error' })
    }
    if (found.kind === 'confirm') return setLink(found)
    setLink(null)
    flagRecovery(true)
    setRecovery(true)
    const { error } = await supabase.auth.setSession({ access_token: found.accessToken, refresh_token: found.refreshToken })
    if (error) {
      console.warn('[reset] Could not start the recovery session:', error.message)
      flagRecovery(false)
      setRecovery(false)
      setLink({ kind: 'error' })
    }
  }, [])

  useEffect(() => {
    let alive = true
    const boot = async () => {
      await loadNotes()
      const url = await Linking.getInitialURL().catch(() => null)
      if (url) await consumeLink(url).catch(() => setLink({ kind: 'error' }))
      const { data } = await supabase.auth.getSession()
      if (!alive) return
      if (!data.session) {
        // A leftover flag with no session behind it has nothing left to protect.
        flagRecovery(false)
        setRecovery(false)
        return setBooting(false)
      }
      await noteUser(data.session.user.id)
      if (note.get(RECOVERY_KEY) === '1') setRecovery(true)
      setSession(data.session)
      setBooting(false)
      // getSession() only reads storage. A deleted user or a revoked token is
      // cleared; a request with no answer (offline) proves nothing.
      const { error } = await supabase.auth.getUser()
      if (alive && error && isDeadSessionError(error)) {
        console.warn('[auth] Stored session is no longer valid:', error.message)
        askedToSignOut.current = true
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
        askedToSignOut.current = false
        await dropStoredSession()
        flagRecovery(false)
        setRecovery(false)
        setSession(null)
        setSessionEnded(true)
      }
    }
    loadAiProvider()
    boot().catch((err) => {
      console.error('[auth] start failed:', err?.message)
      if (alive) setBooting(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION') return // boot() above does this, in order
      if (event === 'PASSWORD_RECOVERY') {
        flagRecovery(true)
        setRecovery(true)
        setLink(null)
      } else if (event === 'SIGNED_OUT') {
        clearReadCache()
        flagRecovery(false)
        setRecovery(false)
        cancelReminders()
        if (!askedToSignOut.current && sessionRef.current) setSessionEnded(true)
        askedToSignOut.current = false
      } else if (event === 'SIGNED_IN') {
        setSessionEnded(false)
        setEmailConfirmed(false)
      }
      // Not awaited: supabase-js holds its lock while this callback runs.
      if (next?.user?.id) noteUser(next.user.id)
      setSession(next)
    })
    const links = Linking.addEventListener('url', ({ url }) => consumeLink(url).catch(() => setLink({ kind: 'error' })))
    // Tokens refresh only while the app is in front (Supabase's advice for React Native).
    const state = AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()))
    return () => {
      alive = false
      sub.subscription.unsubscribe()
      links.remove()
      state.remove()
    }
  }, [consumeLink])

  // Keyed on the user, not the session object: the SDK hands out a new session
  // on every token refresh, and reloading then would throw away open forms.
  const userId = session?.user?.id ?? null
  useEffect(() => {
    let cancelled = false
    setFailed(false)
    if (!userId) return
    setLoaded({ userId: null, profile: null, access: null, stale: false })
    Promise.all([getProfile(userId), fetchAccess()])
      .then(([profile, access]) => {
        if (cancelled) return
        remember(userId, 'me', { profile, access })
        setLoaded({ userId, profile, access, stale: false })
      })
      .catch((err) => {
        if (cancelled) return
        console.warn('[auth] Could not load the profile or access:', err.message)
        // No connection: open with the last known answer. The server still
        // decides every request, so an old "yes" opens nothing by itself.
        const copy = isOffline(err) ? recall(userId, 'me') : null
        if (copy?.profile && copy.access) setLoaded({ userId, ...copy, stale: true })
        else setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [userId, attempt])

  const known = userId !== null && loaded.userId === userId
  const profile = known ? loaded.profile : null
  const access = known ? loaded.access : null
  const aiCompany = useAiProvider()
  const ai = aiChoice(session?.user)
  // Set during render, before any child can ask the coach something.
  setAiAllowed(ai === 'allowed')

  const gate = gateFor({ booting, resetLink: Boolean(link), recovery, session, loadingData: userId !== null && !known, failed, access, profile })

  const refreshProfile = useCallback(async () => {
    if (!userId) return null
    const p = await getProfile(userId)
    setLoaded((l) => {
      remember(userId, 'me', { profile: p, access: l.access })
      return { ...l, profile: p }
    })
    return p
  }, [userId])

  const refreshAccess = useCallback(async () => {
    if (!userId) return null
    const a = await fetchAccess()
    setLoaded((l) => {
      remember(userId, 'me', { profile: l.profile, access: a })
      return { ...l, access: a, stale: false }
    })
    return a
  }, [userId])

  // Back from the background: access may have changed. Quietly; the old value stays on screen.
  useEffect(() => {
    if (!userId) return
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return
      refreshAccess().catch(() => {})
      loadAiProvider()
    })
    return () => sub.remove()
  }, [userId, refreshAccess])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const clearRecovery = useCallback(() => {
    flagRecovery(false)
    setRecovery(false)
    setLink(null)
  }, [])
  const dropLink = useCallback(() => setLink(null), [])
  const failLink = useCallback(() => setLink({ kind: 'error' }), [])

  /**
   * Sign out of this phone: its reminders, copies and drafts go too. Works
   * offline: when the server cannot be told, the stored session is dropped.
   */
  const signOut = useCallback(async () => {
    askedToSignOut.current = true
    await cancelReminders()
    await forgetNotes()
    clearReadCache()
    const result = await signOutHere(supabase)
    if (!result.ok) await dropStoredSession()
    flagRecovery(false)
    setRecovery(false)
    setLink(null)
    setSession(null)
    askedToSignOut.current = false
  }, [])

  const value = useMemo(() => ({
    session, profile, access, gate, recovery, link, emailConfirmed, sessionEnded, ai, aiCompany, stale: loaded.stale,
    retry, refreshAccess, refreshProfile, clearRecovery, dropLink, failLink, signOut,
  }), [session, profile, access, gate, recovery, link, emailConfirmed, sessionEnded, ai, aiCompany, loaded.stale,
    retry, refreshAccess, refreshProfile, clearRecovery, dropLink, failLink, signOut])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export { DRAFT_KEY }
