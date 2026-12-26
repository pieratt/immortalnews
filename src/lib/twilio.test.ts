import { twilioCandidateUrls, twilioSignature, twilioSignatureOk, twiml } from './twilio'

const TOKEN = '12345'
const URL = 'https://wvrld.com/api/twilio/sms'
const PARAMS = { Body: 'https://example.com', From: '+15551212', To: '+18889875302' }
const SIGNATURE = 'Lwl+xCkLBSYz4ufvpL/usoSiDek='

describe('twilioSignature', () => {
  it('matches the Twilio HMAC of the URL plus sorted params', () => {
    expect(twilioSignature(TOKEN, URL, PARAMS)).toBe(SIGNATURE)
  })

  it('accepts that signature on any candidate URL Twilio might have called', () => {
    const urls = twilioCandidateUrls({
      host: 'wvrld.com',
      proto: 'https',
      path: '/api/twilio/sms',
    })
    expect(twilioSignatureOk(TOKEN, SIGNATURE, urls, PARAMS)).toBe(true)
    expect(twilioSignatureOk(TOKEN, 'nope', urls, PARAMS)).toBe(false)
    expect(twilioSignatureOk('other-token', SIGNATURE, urls, PARAMS)).toBe(false)
  })
})

describe('twiml', () => {
  it('escapes a reply and stays empty when there is nothing to say', () => {
    expect(twiml()).not.toContain('<Message>')
    expect(twiml('a <b> & c')).toContain('a &lt;b&gt; &amp; c')
  })
})
