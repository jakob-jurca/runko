import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { isSupabaseConfigured } from './core/supabase'
import { t } from './core/strings'
import Auth from './pages/Auth'
import Dashboard from './pages/Dashboard'
import LegalGate from './components/LegalGate'
import ErrorBoundary from './components/ErrorBoundary'
import { hasAcceptedLegal } from './core/legal'
import NavBar from './components/NavBar'
import { canUseApp } from './core/subscription'
import { getPrefs } from './core/habit'
import { noteOpened } from './web/track'
import { FullScreenSpinner } from './components/Spinner'

// Only reached when the app booted for a guest on "/" (a stale saved session,
// or a stray URL redirected home). Normally main.jsx serves the landing page
// without the app at all.
const Landing = lazy(() => import('./landing/Landing'))

// Every screen but the Dashboard and the login loads on first use (AUDIT P1):
// the first paint no longer carries the 1,500-line onboarding or the paywall.
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Onboarding = lazy(() => import('./pages/Onboarding'))
const Plan = lazy(() => import('./pages/Plan'))
const Chat = lazy(() => import('./pages/Chat'))
const Log = lazy(() => import('./pages/Log'))
const Settings = lazy(() => import('./pages/Settings'))
const Legal = lazy(() => import('./pages/Legal'))
const DeleteInfo = lazy(() => import('./pages/DeleteInfo'))
const History = lazy(() => import('./pages/History'))
const Start = lazy(() => import('./pages/Start'))
const Vzpon = lazy(() => import('./pages/Vzpon'))
const Stats = lazy(() => import('./pages/Stats'))
const Paywall = lazy(() => import('./components/Paywall'))

/**
 * The profile could not be read (offline, server error). NOT the same as "no
 * profile": treating it as one sent runners with a finished setup back into
 * onboarding. Say what happened and let them try again.
 */
function ProfileLoadError() {
  const { retryProfile, signOut } = useAuth()
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-6 text-center">
      <p className="max-w-sm text-sm leading-relaxed text-zinc-300">{t.auth.profileLoadFailed}</p>
      <button onClick={retryProfile} className="btn-primary mt-6">
        {t.auth.retry}
      </button>
      <button onClick={signOut} className="mt-4 text-xs text-zinc-500 underline underline-offset-4 hover:text-zinc-300">
        {t.settings.signOut}
      </button>
    </div>
  )
}

/** Counts the day as used and keeps the reminders' "last seen" (web/track.js). */
function OpenedToday({ userId }) {
  useEffect(() => {
    const seen = () => {
      if (document.visibilityState === 'visible') getPrefs(userId).then((p) => noteOpened(userId, p)).catch(() => {})
    }
    seen()
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [userId])
  return null
}

/** Requires a session AND a completed onboarding profile. */
function Protected({ children, bare = false }) {
  const { session, profile, loading, recovery, profileError, accessError, access } = useAuth()
  if (loading) return <FullScreenSpinner />
  // A recovery session is a real session, so this guard would otherwise wave
  // the user straight through without them ever setting a new password.
  if (recovery) return <Navigate to="/reset-password" replace />
  if (!session) return <Navigate to="/auth" replace />
  // Terms, privacy and the AI-processing notice accepted in their current version (S3, S4).
  if (!hasAcceptedLegal(session.user)) return <LegalGate />
  // Not knowing what the runner may use is no reason to show the paywall.
  if (profileError || accessError) return <ProfileLoadError />
  // No access: the paywall and nothing else. Their data stays where it is.
  if (!canUseApp(access)) return <Paywall />
  if (!profile) return <Navigate to="/onboarding" replace />
  if (bare) return children
  return (
    <div className="min-h-[100dvh] pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-60">
      <OpenedToday userId={profile.id} />
      <NavBar />
      {children}
    </div>
  )
}

/**
 * "/" is the dashboard for a signed-in runner and the landing page for
 * everyone else. Recovery still wins: Protected diverts it to /reset-password.
 */
function Home() {
  const { session, loading, recovery, sessionEnded } = useAuth()
  if (loading) return <FullScreenSpinner />
  // Signed out without asking (the session expired or was revoked): the login
  // screen explains, rather than the marketing page appearing mid-use.
  if (!session && sessionEnded) return <Navigate to="/auth" replace />
  if (!session && !recovery) {
    return (
      <Suspense fallback={<FullScreenSpinner />}>
        <Landing />
      </Suspense>
    )
  }
  return (
    <Protected>
      <Dashboard />
    </Protected>
  )
}

/**
 * The onboarding flow itself. Open to anyone without a profile (first run),
 * and to existing users who deliberately came back to build a plan —
 * "Create my plan" on the dashboard and "Create new plan" in Settings both
 * link to /onboarding?rebuild=1. Without that flag a finished user is sent
 * home, so a stray /onboarding URL can't wipe their setup.
 */
function OnboardingGate({ children }) {
  const { session, profile, loading, recovery, profileError, accessError, access } = useAuth()
  const [params] = useSearchParams()
  if (loading) return <FullScreenSpinner />
  if (recovery) return <Navigate to="/reset-password" replace />
  if (!session) return <Navigate to="/auth" replace />
  if (!hasAcceptedLegal(session.user)) return <LegalGate />
  // Not knowing whether a profile exists is no reason to start one over.
  if (profileError || accessError) return <ProfileLoadError />
  // A new account pays (or starts the trial) before onboarding.
  if (!canUseApp(access)) return <Paywall />
  if (profile && params.get('rebuild') !== '1') return <Navigate to="/" replace />
  return children
}

/**
 * The login screen. Diverts to /reset-password mid-recovery — the emailed
 * link can land here (it is where an unauthenticated user is sent), and
 * showing a login form at that point is exactly the bug this fixes.
 */
function AuthGate() {
  const { session, recovery, loading } = useAuth()
  if (loading) return <FullScreenSpinner />
  if (recovery) return <Navigate to="/reset-password" replace />
  // Already signed in (a bookmark, the back button, a second tab that logged
  // in): a login form here would only invite signing in twice.
  if (session) return <Navigate to="/" replace />
  return <Auth />
}

/**
 * /paket — choose a plan before access ends (old trial, a tester): the same
 * screen as the paywall, reached from Settings → Naročnina.
 */
function PlanPicker() {
  const { session, loading, recovery, accessError } = useAuth()
  if (loading) return <FullScreenSpinner />
  if (recovery) return <Navigate to="/reset-password" replace />
  if (!session) return <Navigate to="/auth" replace />
  if (accessError) return <ProfileLoadError />
  return <Paywall />
}

function ConfigBanner() {
  if (isSupabaseConfigured) return null
  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-amber-400 px-4 py-2 text-center text-sm font-medium text-black">
      {t.errors.supabaseMissing}
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ConfigBanner />
        <ErrorBoundary>
        <Suspense fallback={<FullScreenSpinner />}>
        <Routes>
          <Route path="/auth" element={<AuthGate />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route
            path="/onboarding"
            element={
              <OnboardingGate>
                <Onboarding />
              </OnboardingGate>
            }
          />
          <Route path="/" element={<Home />} />
          <Route path="/paket" element={<PlanPicker />} />
          <Route
            path="/plan"
            element={
              <Protected>
                <Plan />
              </Protected>
            }
          />
          <Route
            path="/chat"
            element={
              <Protected>
                <Chat />
              </Protected>
            }
          />
          <Route
            path="/log"
            element={
              <Protected>
                <Log />
              </Protected>
            }
          />
          <Route
            path="/teki"
            element={
              <Protected>
                <History />
              </Protected>
            }
          />
          <Route path="/zacetek" element={<Protected bare><Start /></Protected>} />
          <Route path="/vzpon" element={<Protected><Vzpon /></Protected>} />
          {/* The creator's own page; the server decides (functions/stats). */}
          <Route path="/pregled" element={<Protected><Stats /></Protected>} />
          <Route
            path="/settings"
            element={
              <Protected>
                <Settings />
              </Protected>
            }
          />
          {/* Public: readable signed in or out (signup links here). */}
          <Route path="/zasebnost" element={<Legal doc="privacy" />} />
          {/* Google Play links here: deleting an account without the app. */}
          <Route path="/izbris-racuna" element={<DeleteInfo />} />
          <Route path="/pogoji" element={<Legal doc="terms" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  )
}
