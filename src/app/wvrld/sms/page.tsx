import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import OldeLegal from '../OldeLegal'
import OldeSmsConsentCopy from '../OldeSmsConsent'

export const metadata: Metadata = {
  title: { absolute: 'wvrld | sms consent' },
}

async function submitSmsConsent(formData: FormData) {
  'use server'
  const phone = String(formData.get('phone') || '').trim()
  const sms = formData.get('sms')
  if (!phone || sms !== 'on') redirect('/sms')
  redirect('/sms?submitted=1')
}

export default async function SmsConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string }>
}) {
  const submitted = (await searchParams).submitted === '1'
  return (
    <OldeLegal
      title="SMS consent"
      lede={
        submitted
          ? 'You agreed to receive account texts from wvrld. Message frequency varies. Message and data rates may apply. Reply STOP to unsubscribe or HELP for help.'
          : 'Enter a mobile number and check the box to agree to account texts from wvrld. The box starts unchecked.'
      }
    >
      {submitted ? (
        <p className="olde-sms-done">Submitted, thank you.</p>
      ) : (
        <form className="olde-sms-consent" action={submitSmsConsent}>
          <label className="olde-sms-field">
            <span>Phone</span>
            <input type="tel" name="phone" inputMode="tel" autoComplete="tel" placeholder="(555) 555-5555" required />
          </label>
          <label className="olde-sms-check">
            <input type="checkbox" name="sms" value="on" defaultChecked={false} required />
            <span>
              <OldeSmsConsentCopy />
            </span>
          </label>
          <input type="submit" name="submit" value="Submit" className="olde-sms-submit" />
        </form>
      )}
      <figure className="olde-sms-shot">
        <p className="olde-sms-shot-note">Screenshot of this consent step, with the checkbox unchecked.</p>
        <img src="/sms-consent.png" alt="The wvrld SMS consent step, with the checkbox unchecked" />
      </figure>
    </OldeLegal>
  )
}
