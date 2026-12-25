import { useRef, useState } from 'react'
import { View } from 'react-native'
import { supabase } from '../../src/core/supabase'
import { legalAcceptance } from '../../src/core/legal'
import { signUp, logIn, requestPasswordReset, resendConfirmation, MIN_PASSWORD_LENGTH } from '../../src/core/auth-flows'
import { t } from '../../src/core/strings'
import { useAuth, resetRedirectUrl, confirmRedirectUrl } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import LegalConsent from '../components/LegalConsent'
import { Button, Input, LinkText, Notice, PasswordInput, StatusText, Text } from '../components/ui'

/** Login, sign-up and forgotten password. The flows and their messages live in core/auth-flows.js. */
export default function Auth() {
  const { sessionEnded, emailConfirmed } = useAuth()
  const [mode, setMode] = useState('login') // 'login' | 'signup' | 'forgot'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [failure, setFailure] = useState(null)
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const passwordRef = useRef(null)

  const switchTo = (next) => {
    setMode(next)
    setFailure(null)
    setInfo('')
  }

  const submit = async () => {
    if (busy) return
    setFailure(null)
    setInfo('')
    if (mode === 'signup' && !accepted) return setFailure({ code: 'consent_required', message: t.legal.signupConsentRequired })
    setBusy(true)
    try {
      if (mode === 'signup') {
        const result = await signUp(supabase, { email, password, redirectTo: confirmRedirectUrl(), metadata: legalAcceptance() })
        if (!result.ok) setFailure(result)
        else if (result.needsConfirmation) {
          setMode('login')
          setInfo(t.auth.confirmEmail)
        }
      } else if (mode === 'forgot') {
        const result = await requestPasswordReset(supabase, { email, redirectTo: resetRedirectUrl() })
        // The same answer whether or not the address has an account.
        if (result.ok) setInfo(result.message)
        else setFailure(result)
      } else {
        const result = await logIn(supabase, { email, password })
        if (!result.ok) setFailure(result)
        // On success the guards in _layout.jsx open the app.
      }
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setBusy(true)
    const result = await resendConfirmation(supabase, { email, redirectTo: confirmRedirectUrl() })
    setBusy(false)
    if (!result.ok) return setFailure(result)
    setFailure(null)
    setInfo(result.message)
  }

  // A wrong password and an unknown address get the same answer; both are when to offer a reset.
  const offerReset = failure?.code === 'invalid_credentials' || failure?.code === 'user_exists'
  const title = { login: t.auth.loginTitle, signup: t.mobile.signupTitle, forgot: t.auth.forgotTitle }[mode]
  const action = { login: t.auth.loginButton, signup: t.mobile.signupButton, forgot: t.auth.forgotButton }[mode]

  return (
    <AuthShell title={title} subtitle={{ signup: t.mobile.signupNote, forgot: t.auth.forgotIntro }[mode]}>
      <View className="gap-5">
        {sessionEnded && !failure && !info && <Notice tone="amber">{t.auth.sessionEnded}</Notice>}
        {emailConfirmed && !failure && !info && <Notice icon="CheckCircle">{t.mobile.emailConfirmed}</Notice>}
        <Input
          label={t.auth.email}
          value={email}
          onChangeText={setEmail}
          placeholder={t.auth.emailPlaceholder}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="username"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType={mode === 'forgot' ? 'send' : 'next'}
          onSubmitEditing={() => (mode === 'forgot' ? submit() : passwordRef.current?.focus())}
          submitBehavior={mode === 'forgot' ? 'blurAndSubmit' : 'submit'}
        />
        {mode !== 'forgot' && (
          <View>
            <PasswordInput
              label={t.auth.password}
              inputRef={passwordRef}
              value={password}
              onChangeText={setPassword}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              textContentType={mode === 'signup' ? 'newPassword' : 'password'}
              placeholder={mode === 'signup' ? t.reset.tooShort(MIN_PASSWORD_LENGTH) : ''}
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            {mode === 'login' && <LinkText className="mt-1" onPress={() => switchTo('forgot')}>{t.auth.forgotPassword}</LinkText>}
          </View>
        )}
        {mode === 'signup' && <LegalConsent checked={accepted} onChange={setAccepted} />}
        {failure && (
          <View className="rounded-xl bg-rose-500/10 p-4" accessibilityRole="alert" accessibilityLiveRegion="assertive">
            <Text className="leading-relaxed text-rose-300">{failure.message}</Text>
            {offerReset && <LinkText onPress={() => switchTo('forgot')}>{t.auth.resetCta}</LinkText>}
            {failure.code === 'email_not_confirmed' && <LinkText onPress={resend} disabled={busy}>{t.auth.confirmResend}</LinkText>}
          </View>
        )}
        <StatusText>{info}</StatusText>
        <Button title={action} onPress={submit} busy={busy} disabled={!email.trim() || (mode !== 'forgot' && !password)} />
        {mode === 'forgot'
          ? <LinkText tone="plain" className="self-center" onPress={() => switchTo('login')}>{t.auth.backToLogin}</LinkText>
          : (
            <View className="flex-row flex-wrap items-center justify-center gap-x-2">
              <Text className="text-zinc-300">{mode === 'login' ? t.auth.noAccount : t.auth.haveAccount}</Text>
              <LinkText className="self-center" onPress={() => switchTo(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? t.auth.signup : t.auth.loginButton}</LinkText>
            </View>
          )}
      </View>
    </AuthShell>
  )
}
