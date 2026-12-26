import { inboundSmsPlan } from './inboundSms'

describe('inboundSmsPlan', () => {
  it('files a text that contains a link', () => {
    expect(inboundSmsPlan('look at this https://example.com/a')).toEqual({
      file: true,
      text: 'look at this https://example.com/a',
    })
  })

  it('asks for a link when the text has none', () => {
    const plan = inboundSmsPlan('hello')
    expect(plan.file).toBe(false)
    if (!plan.file) expect(plan.reply).toMatch(/link/i)
  })

  it('collapses whitespace', () => {
    const plan = inboundSmsPlan('  https://example.com/a   \n  note  ')
    expect(plan).toEqual({ file: true, text: 'https://example.com/a note' })
  })
})
