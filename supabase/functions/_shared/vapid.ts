/** The server's VAPID pair, made once and kept in app_keys (service role only). */
// @ts-ignore — plain JS, shared with the tests.
import { newVapidKeys } from './webpush.js'

// deno-lint-ignore no-explicit-any
export async function vapidKeys(admin: any) {
  const read = async () => {
    const { data, error } = await admin.from('app_keys').select('value').eq('name', 'vapid').maybeSingle()
    if (error) throw new Error(`app_keys: ${error.message}`)
    return data ? JSON.parse(data.value) : null
  }
  let keys = await read()
  if (!keys) {
    // Two first calls at once: one insert wins, both read the winner.
    await admin.from('app_keys').upsert({ name: 'vapid', value: JSON.stringify(await newVapidKeys()) }, { onConflict: 'name', ignoreDuplicates: true })
    keys = await read()
  }
  return { ...keys, subject: Deno.env.get('APP_URL') ?? 'https://runko-omega.vercel.app' }
}
