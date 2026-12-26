import Link from 'next/link'
import { wvrldPrivacyPath, wvrldTermsPath } from '@/lib/wvrldRoutes'

/** The consent sentence reviewers have to be able to read, checkbox unchecked. */
export default function OldeSmsConsentCopy() {
  return (
    <>
      I agree to receive account texts from wvrld at this number. wvrld will text me when a link I send is filed. Message frequency varies. Message and data rates may apply. Reply STOP to unsubscribe or HELP for help.{' '}
      <Link href={wvrldPrivacyPath()}>Privacy Policy</Link>
      {' · '}
      <Link href={wvrldTermsPath()}>Terms & Conditions</Link>
    </>
  )
}
