import {
  applySandStateDisplay,
  applySandStateOp,
  asSandStateData,
  SandStateError,
  SAND_STATE_MAX_APPEND,
} from './sandState'

describe('applySandStateOp', () => {
  it('returns the whole document on getAll', () => {
    const result = applySandStateOp({ clicks: 3 }, { op: 'getAll' })
    expect(result.data).toEqual({ clicks: 3 })
  })

  it('increments from zero when the key is missing', () => {
    const result = applySandStateOp({}, { op: 'increment', key: 'clicks' })
    expect(result.value).toBe(1)
    expect(result.data.clicks).toBe(1)
  })

  it('increments by a custom amount', () => {
    const result = applySandStateOp({ clicks: 10 }, { op: 'increment', key: 'clicks', by: 5 })
    expect(result.value).toBe(15)
  })

  it('keeps a multi-million counter as an exact integer', () => {
    const result = applySandStateOp({ clicks: 1_999_999 }, { op: 'increment', key: 'clicks' })
    expect(result.value).toBe(2_000_000)
  })

  it('sets and reads a string', () => {
    const set = applySandStateOp({}, { op: 'set', key: 'title', value: 'Hello' })
    expect(set.data.title).toBe('Hello')
    const get = applySandStateOp(set.data, { op: 'get', key: 'title' })
    expect(get.value).toBe('Hello')
  })

  it('appends guestbook rows and drops the oldest when full', () => {
    let data = {}
    for (let i = 0; i < 3; i += 1) {
      data = applySandStateOp(data, {
        op: 'append',
        key: 'comments',
        value: { name: 'Ada', text: `hi ${i}` },
      }).data
    }
    expect(Array.isArray(data.comments) && data.comments).toHaveLength(3)

    const full = { comments: Array.from({ length: SAND_STATE_MAX_APPEND }, (_, i) => `old-${i}`) }
    const rolled = applySandStateOp(full, { op: 'append', key: 'comments', value: 'newest' })
    expect(rolled.data.comments).toHaveLength(SAND_STATE_MAX_APPEND)
    expect((rolled.data.comments as string[])[0]).toBe('old-1')
    expect((rolled.data.comments as string[]).at(-1)).toBe('newest')
  })

  it('rejects invalid keys', () => {
    expect(() => applySandStateOp({}, { op: 'set', key: '1bad', value: 1 }))
      .toThrow(/start with a letter/)
  })

  it('deletes a key', () => {
    const result = applySandStateOp({ clicks: 9, title: 'x' }, { op: 'delete', key: 'clicks' })
    expect(result.data).toEqual({ title: 'x' })
  })
})

describe('applySandStateDisplay', () => {
  it('writes the stored count into the state node', () => {
    const html = '<button><span data-sand-state="clicks">0</span>!</button>'
    expect(applySandStateDisplay(html, { clicks: 12 })).toBe(
      '<button><span data-sand-state="clicks">12</span>!</button>',
    )
  })
})

describe('asSandStateData', () => {
  it('coerces missing or non-object JSON to an empty document', () => {
    expect(asSandStateData(null)).toEqual({})
    expect(asSandStateData([])).toEqual({})
    expect(asSandStateData({ clicks: 2 })).toEqual({ clicks: 2 })
  })
})
