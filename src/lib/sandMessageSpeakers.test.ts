import { resolveBubbleSpeaker, speakerWhoLabel } from './sandMessageSpeakers'

const jack = {
  id: 2,
  username: 'jack',
  slug: 'jack',
  avatarUrl: 'https://example.com/jack.jpg',
}

const pieratt = {
  id: 1,
  username: 'pieratt',
  slug: 'pieratt',
  avatarUrl: 'https://example.com/pieratt.jpg',
}

describe('resolveBubbleSpeaker', () => {
  it('shows generation user prompts as the chat owner, not the ghostwriting admin', () => {
    const speaker = resolveBubbleSpeaker(
      {
        role: 'user',
        provider: 'artifact-generation-user',
        authorProfile: pieratt,
        speakerProfile: pieratt,
        model: 'gpt-5.6-sol',
      },
      jack,
    )
    expect(speaker.username).toBe('jack')
    expect(speaker.avatarUrl).toBe(jack.avatarUrl)
    expect(speakerWhoLabel('user', speaker.username)).toBe('@jack')
  })

  it('keeps ordinary chat user bubbles on their author profile', () => {
    const speaker = resolveBubbleSpeaker(
      {
        role: 'user',
        provider: 'public-chat-user',
        authorProfile: pieratt,
        speakerProfile: pieratt,
        model: null,
      },
      jack,
    )
    expect(speaker.username).toBe('pieratt')
  })

  it('shows assistant bubbles as the twin speaker / owner', () => {
    const speaker = resolveBubbleSpeaker(
      {
        role: 'assistant',
        provider: 'artifact-generation-ai',
        authorProfile: pieratt,
        speakerProfile: jack,
        model: 'gpt-5.6-sol',
      },
      jack,
    )
    expect(speaker.username).toBe('jack')
    expect(speakerWhoLabel('assistant', speaker.username)).toBe('&jack')
  })
})
