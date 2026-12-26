import type { Metadata } from 'next'
import Link from 'next/link'
import OldeLegal, { OldeLegalSection } from '../OldeLegal'
import { wvrldTermsPath } from '@/lib/wvrldRoutes'

export const metadata: Metadata = {
  title: { absolute: 'wvrld | privacy policy' },
}

export default function PrivacyPage() {
  return (
    <OldeLegal
      title="Privacy Policy"
      lede="wvrld is a commonplace book at wvrld.com. This policy covers the site and the account texts wvrld sends after you link your own phone."
    >
      <OldeLegalSection heading="The account">
        <p>
          An account holds the email you sign in with, your username, and the profile you choose to show: a name, a description, pictures, and the posts you file.
        </p>
        <p>
          If you link a mobile number in Settings, wvrld stores that number with your account. It is stored so a text from that phone can be matched to you.
        </p>
      </OldeLegalSection>
      <OldeLegalSection heading="Texts">
        <p>
          A text you send that contains a link is filed on your account the same way a paste is. The link, and any words beside it, become a post.
        </p>
        <p>
          wvrld uses the number to reply about that text: that the phone is linked, that a link was filed, or that the text had no link to file. Message frequency follows how often you write. Message and data rates may apply.
        </p>
      </OldeLegalSection>
      <OldeLegalSection heading="Sharing">
        <p>
          We do not share, sell, or provide your mobile phone number or messaging consent data to third parties or affiliates for marketing or promotional purposes.
        </p>
        <p>
          Twilio carries the texts. The number is given to Twilio only so a reply can be delivered. It is not given to anyone for marketing or promotions.
        </p>
      </OldeLegalSection>
      <OldeLegalSection heading="Your number">
        <p>
          You can remove the number in Settings. A text of STOP to the wvrld number unsubscribes you from further texts. HELP returns a short note. START opts back in.
        </p>
        <p>
          Questions about this policy can go to the site, or to @pieratt. The companion page is the{' '}
          <Link href={wvrldTermsPath()}>Terms & Conditions</Link>.
        </p>
      </OldeLegalSection>
    </OldeLegal>
  )
}
