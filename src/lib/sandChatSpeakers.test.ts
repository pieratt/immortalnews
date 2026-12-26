import { describe, expect, it } from 'vitest'
import {
  labeledHistoryContent,
  parseAiMentions,
  resolveAiSpeakers,
} from './sandChatSpeakers'

describe('sandChatSpeakers', () => {
  it('parses unique &handles in order', () => {
    expect(parseAiMentions('hey &Alice and &bob, also &alice again')).toEqual(['alice', 'bob'])
  })

  it('summons mentioned twins for any asker', () => {
    const owner = { id: 1, username: 'host', slug: 'host' }
    const alice = { id: 2, username: 'alice', slug: 'alice' }
    expect(resolveAiSpeakers({
      prompt: 'what do you think &alice?',
      askerProfileId: 9,
      owner,
      mentioned: [alice],
    })).toEqual([alice])
  })

  it('summons the twin for the owner on their own chat without a summon', () => {
    const owner = { id: 1, username: 'host', slug: 'host' }
    expect(resolveAiSpeakers({
      prompt: 'twitter user eigenrobot please',
      askerProfileId: 1,
      owner,
      mentioned: [],
    })).toEqual([owner])
  })

  it('leaves visitor feedback human-only without a summon', () => {
    const owner = { id: 1, username: 'host', slug: 'host' }
    expect(resolveAiSpeakers({
      prompt: 'nice take',
      askerProfileId: 9,
      owner,
      mentioned: [],
    })).toEqual([])
  })

  it('summons the twin when Reply targets an AI bubble', () => {
    const owner = { id: 1, username: 'host', slug: 'host' }
    expect(resolveAiSpeakers({
      prompt: 'tell me more',
      askerProfileId: 9,
      owner,
      mentioned: [],
      replyToAi: true,
    })).toEqual([owner])
  })

  it('keeps replies to humans human-only unless &summoned', () => {
    const owner = { id: 1, username: 'host', slug: 'host' }
    expect(resolveAiSpeakers({
      prompt: 'sup man hows your morning going',
      askerProfileId: 1,
      owner,
      mentioned: [],
      replyToAi: false,
      replyToHuman: true,
    })).toEqual([])
    const alice = { id: 2, username: 'alice', slug: 'alice' }
    expect(resolveAiSpeakers({
      prompt: 'what do you think &alice?',
      askerProfileId: 1,
      owner,
      mentioned: [alice],
      replyToAi: false,
      replyToHuman: true,
    })).toEqual([alice])
  })

  it('labels history turns with @ and &', () => {
    expect(labeledHistoryContent({
      role: 'user',
      content: 'hello',
      speakerUsername: 'pieratt',
      ownerUsername: 'host',
    })).toBe('@pieratt: hello')
    expect(labeledHistoryContent({
      role: 'assistant',
      content: 'hi',
      speakerUsername: 'alice',
      ownerUsername: 'host',
    })).toBe('&alice: hi')
  })
})
