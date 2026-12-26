import { SUPABASE_URL, SUPABASE_ANON_KEY } from './env'
import { setAiProvider } from './ai-provider.js'

/** Ask the server which AI company is in use. Quiet on failure: the last answer stands. */
export async function loadAiProvider() {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/ai-proxy`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } })
    if (res.ok) setAiProvider((await res.json())?.provider)
  } catch {
    /* offline */
  }
}
