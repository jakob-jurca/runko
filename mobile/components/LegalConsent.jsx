import { useRouter } from 'expo-router'
import { t } from '../../src/core/strings'
import { CheckRow, Text } from './ui'

/** 15+, the terms and the privacy policy: one box, both texts a tap away. */
export default function LegalConsent({ checked, onChange }) {
  const router = useRouter()
  const link = (path, label) => (
    <Text accessibilityRole="link" className="font-semibold text-primary-light underline" onPress={() => router.push(path)}>{label}</Text>
  )
  const plain = `${t.legal.signupConsentPrefix}${t.legal.termsAccepted}${t.legal.signupConsentAnd}${t.legal.privacyAccepted}${t.legal.signupConsentSuffix}`
  return (
    <CheckRow checked={checked} onChange={onChange} label={plain}>
      {t.legal.signupConsentPrefix}{link('/pogoji', t.legal.termsAccepted)}{t.legal.signupConsentAnd}{link('/zasebnost', t.legal.privacyAccepted)}{t.legal.signupConsentSuffix}
    </CheckRow>
  )
}
