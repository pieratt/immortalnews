import {
  buildObjectWorkspaceContext,
  buildObjectChatSystem,
  parseObjectChatResponse,
  wantsObjectWrite,
} from './artifactChatObject'

describe('wantsObjectWrite', () => {
  it('treats the click-count headline ask as a write', () => {
    expect(wantsObjectWrite(
      'Can we update it so that the headline is a running count of how many times its been clicked?',
    )).toBe(true)
  })

  it('is false for a plain question', () => {
    expect(wantsObjectWrite('what does this button do?')).toBe(false)
  })

  it('treats a persistence / timing complaint as a write', () => {
    expect(wantsObjectWrite(
      'the timing of the sound effect is way still off, long delay after I click, please try again. AND a bigger problem, the counts aren\'t adding up over time? I had hoped we would have this hooked up to a json file',
    )).toBe(true)
  })
})

describe('parseObjectChatResponse', () => {
  it('reads tagged chat + html', () => {
    const parsed = parseObjectChatResponse(`
<sand-chat>Headline now shows the shared click count.</sand-chat>
<sand-html><!doctype html><html><head><title>x</title></head><body><h1>0</h1></body></html></sand-html>
`)
    expect(parsed.reply).toContain('shared click count')
    expect(parsed.html).toContain('<h1>0</h1>')
  })
})

describe('buildObjectWorkspaceContext', () => {
  it('includes the live prompt and html as a writable workspace', () => {
    const context = buildObjectWorkspaceContext({
      title: 'Big Button Sound',
      type: 'blank',
      prompt: 'A giant button that makes a sound.',
      html: '<!doctype html><html><body>Tap Me!</body></html>',
      canWrite: true,
    })
    expect(context).toContain('PROMPT.md:')
    expect(context).toContain('INDEX.HTML:')
    expect(context).toContain('Tap Me!')
    expect(context).toContain('ACCESS: read/write')
  })

  it('instructs the twin to implement from source rather than give tutorials', () => {
    const system = buildObjectChatSystem({
      speakerHandle: 'pieratt',
      stylePrompt: 'Keep it stark.',
      canWrite: true,
    })
    expect(system).toContain('Inspect the supplied PROMPT.md and INDEX.HTML')
    expect(system).toContain('Do not answer with a plan')
    expect(system).toContain('data-sand-click-count')
    expect(system).toContain('window.sand.state')
    expect(system).toContain('data-sand-increment')
    expect(system).toContain('do not propose Firebase')
    expect(system).toContain('survives reloads and years')
  })
})
