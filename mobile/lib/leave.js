/**
 * Account deletion, step by step, with everything it touches passed in, so
 * the order is tested without a phone: the server deletes first; only when it
 * says yes is this phone cleared.
 */
export async function deleteAccountHere({ password, deleteOnServer, clearPhone }) {
  try {
    await deleteOnServer(password)
  } catch (err) {
    return { ok: false, code: err?.code ?? null, message: err?.message ?? '' }
  }
  await clearPhone()
  return { ok: true }
}
