/** Hands a file to the phone's share sheet: save it, mail it, send it on. */
import { Platform } from 'react-native'

async function shareFile(name, content, { base64 = false, mimeType, UTI }) {
  const { File, Paths } = require('expo-file-system')
  const Sharing = require('expo-sharing')
  const file = new File(Paths.cache, name)
  if (file.exists) file.delete()
  file.create()
  try {
    await file.write(content, base64 ? { encoding: 'base64' } : undefined)
    await Sharing.shareAsync(file.uri, { mimeType, UTI, dialogTitle: name })
  } finally {
    // The copy in the cache is personal data: gone once the sheet has it.
    try { file.delete() } catch { /* the system clears its cache */ }
  }
}

export async function shareJson(name, data) {
  const text = JSON.stringify(data, null, 2)
  if (Platform.OS === 'web') return saveInBrowser(name, new Blob([text], { type: 'application/json' }))
  return shareFile(name, text, { mimeType: 'application/json', UTI: 'public.json' })
}

export async function sharePng(name, base64) {
  if (Platform.OS === 'web') return saveInBrowser(name, await (await fetch(`data:image/png;base64,${base64}`)).blob())
  return shareFile(name, base64, { base64: true, mimeType: 'image/png', UTI: 'public.png' })
}

/** The browser preview only. */
function saveInBrowser(name, blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
