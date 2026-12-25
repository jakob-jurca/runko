import { check, summary } from '../../tests/harness.mjs'
import { parseAuthLink } from '../lib/auth-link.js'

const ok = parseAuthLink('runko://reset-password#access_token=AAA.bbb&refresh_token=rrr&expires_in=3600&type=recovery')
check('reset link with tokens is recognised', ok.kind === 'recovery' && ok.accessToken === 'AAA.bbb' && ok.refreshToken === 'rrr')
const tapped = parseAuthLink('runko://reset-password?token_hash=abc123&type=recovery')
check('reset link with token_hash waits for a tap', tapped.kind === 'confirm' && tapped.tokenHash === 'abc123' && tapped.tokenType === 'recovery')
check('the same link opened in a development build', parseAuthLink('exp://192.168.1.5:8081/--/reset-password?token_hash=a&type=recovery').kind === 'confirm')
const expired = parseAuthLink('runko://reset-password#error=access_denied&error_code=otp_expired&error_description=x')
check('expired link is an error', expired.kind === 'error' && expired.errorCode === 'otp_expired')
check('error wins over tokens', parseAuthLink('runko://x#error_code=otp_expired&access_token=a&refresh_token=b&type=recovery').kind === 'error')
check('a reset link without its refresh token is an error', parseAuthLink('runko://x#access_token=a&type=recovery').kind === 'error')
check('a confirmed address does not sign anyone in', JSON.stringify(parseAuthLink('runko://auth#access_token=a&refresh_token=b&type=signup')) === '{"kind":"confirmed"}')
check('plain deep link is nothing', parseAuthLink('runko://reset-password').kind === null && parseAuthLink('runko://').kind === null)
check('null and garbage are nothing', parseAuthLink(null).kind === null && parseAuthLink(42).kind === null)

export const result = summary('auth-link')
