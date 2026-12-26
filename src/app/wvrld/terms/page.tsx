import type { Metadata } from 'next'
import Link from 'next/link'
import OldeLegal, { OldeLegalSection } from '../OldeLegal'
import { wvrldPrivacyPath } from '@/lib/wvrldRoutes'

export const metadata: Metadata = {
  title: { absolute: 'wvrld | terms & conditions' },
}

export default function TermsPage() {
  return (
    <OldeLegal
      title="Terms & Conditions"
      lede="These terms cover use of wvrld at wvrld.com, including the account texts sent after you link your own phone."
    >
      <OldeLegalSection heading="The record">
        <p>
          wvrld is a commonplace book. Posts you file are part of the public record on the site, the same as a paste.
        </p>
        <p>
          Texting a link to the wvrld number files it on the account that number is linked to. You can use the rest of the site without linking a phone.
        </p>
      </OldeLegalSection>
      <OldeLegalSection heading="SMS Terms">
        <p>
          Account texts from wvrld are replies to a member who linked their own phone in Settings on wvrld.com. You opt in by entering that number, choosing Link, and texting the code shown on the form from the same phone.
        </p>
        <p>
          Message frequency varies with how often you text a link. Message and data rates may apply. Reply STOP to opt out, START to opt back in, and HELP for help.
        </p>
        <p>
          Consent to receive texts is not required to keep an account. The program is described in the{' '}
          <Link href={wvrldPrivacyPath()}>Privacy Policy</Link>.
        </p>
      </OldeLegalSection>
      <OldeLegalSection heading="The service">
        <p>
          wvrld can change, pause, or end the site or the texting. These terms are the ones on this page. The date at the top is the current version.
        </p>
        <p>
          Questions can go to the site, or to @pieratt.
        </p>
      </OldeLegalSection>
    </OldeLegal>
  )
}
