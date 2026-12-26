import {
  clipOldeChatPassage,
  oldeChatFromShareData,
  oldeChatFromClaudeSnapshot,
  chatgptShareId,
  claudeShareId,
} from './oldeChatShare'

describe('clipOldeChatPassage', () => {
  it('keeps short text intact and clips long answers at a sentence', () => {
    expect(clipOldeChatPassage('Short.', 40)).toBe('Short.')
    const long = 'Leibniz was a sincere Christian. He stayed Lutheran. Extra words follow here to force a clip past the limit of this helper.'
    const clipped = clipOldeChatPassage(long, 60)
    expect(clipped.endsWith('…') || clipped.endsWith('.')).toBe(true)
    expect(clipped.length).toBeLessThanOrEqual(62)
  })
})

describe('share ids', () => {
  it('pulls chatgpt and claude share ids', () => {
    expect(chatgptShareId('https://chatgpt.com/share/6a9c2de1-f040-83e9-96e6-71fc92c9bf5a')).toBe(
      '6a9c2de1-f040-83e9-96e6-71fc92c9bf5a',
    )
    expect(chatgptShareId('https://chat.com/share/abc')).toBe('abc')
    expect(chatgptShareId('https://example.com/share/abc')).toBeNull()
    expect(claudeShareId('https://claude.ai/share/snap-1')).toBe('snap-1')
  })
})

describe('oldeChatFromShareData', () => {
  it('takes the first user question and the first assistant answer', () => {
    const chat = oldeChatFromShareData(
      {
        title: 'Leibniz Religious Beliefs',
        linear_conversation: [
          {
            message: {
              author: { role: 'user' },
              create_time: 1,
              content: { content_type: 'text', parts: ['What were Leibniz’s religious beliefs?'] },
            },
          },
          {
            message: {
              author: { role: 'assistant' },
              create_time: 2,
              content: {
                content_type: 'text',
                parts: ['Leibniz was a sincere Christian—but a highly philosophical, ecumenical one.'],
              },
            },
          },
        ],
      },
      'ChatGPT',
    )
    expect(chat).toEqual({
      question: 'What were Leibniz’s religious beliefs?',
      answer: 'Leibniz was a sincere Christian—but a highly philosophical, ecumenical one.',
      model: 'ChatGPT',
      title: 'Leibniz Religious Beliefs',
    })
  })

  it('skips short status lines and keeps the finished answer', () => {
    const chat = oldeChatFromShareData(
      {
        title: 'Leibniz Religious Beliefs',
        linear_conversation: [
          {
            message: {
              author: { role: 'user' },
              create_time: 1,
              content: { content_type: 'text', parts: ['What was his faith?'] },
            },
          },
          {
            message: {
              author: { role: 'assistant' },
              create_time: 2,
              content: { content_type: 'text', parts: ['I’ll look that up.'] },
            },
          },
          {
            message: {
              author: { role: 'assistant' },
              create_time: 3,
              content: {
                content_type: 'text',
                parts: ['Leibniz was a sincere Christian—but a highly philosophical, ecumenical one. Formally, he remained Lutheran.'],
              },
            },
          },
        ],
      },
      'ChatGPT',
    )
    expect(chat?.answer.startsWith('Leibniz was a sincere Christian')).toBe(true)
    expect(chat?.question).toBe('What was his faith?')
  })
})

describe('oldeChatFromClaudeSnapshot', () => {
  it('reads human/claude turns from a snapshot payload', () => {
    const chat = oldeChatFromClaudeSnapshot(
      {
        snapshot_name: 'A question',
        chat_messages: [
          { sender: 'human', text: 'What is a monad?' },
          { sender: 'assistant', content: [{ type: 'text', text: 'A monad is a simple substance.' }] },
        ],
      },
      'Claude',
    )
    expect(chat).toEqual({
      question: 'What is a monad?',
      answer: 'A monad is a simple substance.',
      model: 'Claude',
      title: 'A question',
    })
  })
})
