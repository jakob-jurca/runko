/**
 * The app's few settings that are not secrets. ONE place for each.
 *
 * SUPPORT_EMAIL: where runners write and where reported coach answers go. It
 * does not exist yet. scripts/check-release.mjs refuses a store build while it
 * is empty (OWNER_STEPS.md says how to set it). The website has its own
 * setting with the same address: VITE_SUPPORT_EMAIL.
 */
export const SUPPORT_EMAIL = ''
