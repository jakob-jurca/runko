import { useSyncExternalStore } from 'react'
import { aiProvider, onAiProviderChange } from '../../src/core/ai-provider'

/** The AI provider's id; a screen that names the company draws again when it changes. */
export const useAiProvider = () => useSyncExternalStore(onAiProviderChange, aiProvider)
