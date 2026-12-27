/** @jest-environment node */
import { isSmsFrom, isTwilioSigned, smsNote, twilioSignature } from './immortalSms'

describe('texting IMMORTAL', () => {
  // The worked example in Twilio's own notes on checking a request.
  const url = 'https://mycompany.com/myapp.php?foo=1&bar=2'
  const fields = { CallSid: 'CA1234567890ABCDE', Caller: '+12349013030', Digits: '1234', From: '+12349013030', To: '+18005551212' }

  it('signs a request the way Twilio does', () => {
    expect(twilioSignature('12345', url, fields)).toBe('0/KCTR6DLpKmkAf8muzZqo1nDgQ=')
  })

  it('hears only a request with the right signature', () => {
    const good = twilioSignature('12345', url, fields)
    expect(isTwilioSigned('12345', ['http://inside/myapp.php', url], fields, good)).toBe(true)
    expect(isTwilioSigned('12345', [url], { ...fields, Digits: '9999' }, good)).toBe(false)
    expect(isTwilioSigned('other', [url], fields, good)).toBe(false)
    expect(isTwilioSigned('12345', [url], fields, null)).toBe(false)
    expect(isTwilioSigned('', [url], fields, good)).toBe(false)
  })

  it('files only for the phones it was told of', () => {
    expect(isSmsFrom('+15551234567', '+15551234567')).toBe(true)
    expect(isSmsFrom('+15551234567', '+1 (555) 765-4321, +1 555 123 4567')).toBe(true)
    expect(isSmsFrom('+15550000000', '+15551234567')).toBe(false)
    expect(isSmsFrom('', '')).toBe(false)
  })

  it('files a bare link as the thing it points to, and words as words', () => {
    expect(smsNote(' https://x.com/someone/status/123 ')).toEqual({ text: 'https://x.com/someone/status/123', links: true })
    expect(smsNote('https://youtu.be/abc https://x.com/a/status/1')?.links).toBe(true)
    expect(smsNote('look at this https://youtu.be/abc')).toEqual({ text: 'look at this https://youtu.be/abc', links: false })
    expect(smsNote('   ')).toBeNull()
  })
})
