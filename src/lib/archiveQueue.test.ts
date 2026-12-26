import { ARCHIVE_BOTS } from './archiveBot'
import {
  QUEUE_HANDLES,
  QUEUE_OWNER_HANDLE,
  QUEUE_TARGET_PER_HANDLE,
  QUEUE_SEED_TARGET,
  QUEUE_SEED_PER_SLOT,
  QUEUE_DRIP_CAP,
  thinnestQueueSlot,
  nextQueueSlot,
  nextQueueSlotAfter,
  pickRandomQueueHandle,
  queueFillRounds,
  queueSeedRoom,
  queueFromForRecall,
  queueReplaceSlot,
} from './archiveQueue'
import { isOldeQueuePostAs, isOldeAiHandle, oldeAiAspectName, OLDE_QUEUE_POST_AS } from './oldeTechShared'

describe('archive queue', () => {
  it('keeps the radios as assistants, posting as pieratt', () => {
    expect(QUEUE_OWNER_HANDLE).toBe('pieratt')
    expect(QUEUE_HANDLES).toEqual(ARCHIVE_BOTS.map(bot => bot.handle))
    expect(QUEUE_SEED_PER_SLOT).toBe(40)
    expect(QUEUE_SEED_TARGET).toBe(200)
    expect(QUEUE_TARGET_PER_HANDLE).toBe(70)
  })

  it('keeps radio handles for recall, but publish is the owner', () => {
    expect(QUEUE_OWNER_HANDLE).toBe('pieratt')
    expect([...OLDE_QUEUE_POST_AS]).toEqual(['pieratt', 'followsophia', 'drstrangeloop', 'dienew'])
    expect(isOldeQueuePostAs('pieratt')).toBe(true)
    expect(isOldeQueuePostAs('followsophia')).toBe(true)
    expect(isOldeQueuePostAs('dienew')).toBe(true)
    expect(isOldeQueuePostAs('soul')).toBe(true)
    expect(isOldeQueuePostAs('albert')).toBe(false)
  })

  it('treats followsophia, drstrangeloop, and dienew as the AI radios', () => {
    expect(isOldeAiHandle('followsophia')).toBe(true)
    expect(isOldeAiHandle('drstrangeloop')).toBe(true)
    expect(isOldeAiHandle('dienew')).toBe(true)
    expect(isOldeAiHandle('soul')).toBe(true)
    expect(isOldeAiHandle('beauty')).toBe(true)
    expect(isOldeAiHandle('pieratt')).toBe(false)
    expect(oldeAiAspectName('followsophia')).toBe('Soul')
    expect(oldeAiAspectName('soul')).toBe('Soul')
    expect(oldeAiAspectName('drstrangeloop')).toBe('Mind')
    expect(oldeAiAspectName('dienew')).toBe('Aesthetics')
  })

  it('rotates the same desks as the front-page folders', () => {
    expect(nextQueueSlot(0)).toBe('tweets')
    expect(nextQueueSlot(1)).toBe('instagram')
    expect(nextQueueSlot(2)).toBe('video')
    expect(nextQueueSlot(3)).toBe('words')
    expect(nextQueueSlot(4)).toBe('images')
    expect(nextQueueSlot(5)).toBe('tweets')
  })

  it('dumps a big pile onto an empty desk, then drips', () => {
    expect(queueSeedRoom(0)).toBe(QUEUE_SEED_TARGET)
    expect(queueSeedRoom(27)).toBe(173)
    expect(queueSeedRoom(200)).toBe(0)
    expect(QUEUE_DRIP_CAP).toBeGreaterThanOrEqual(QUEUE_SEED_TARGET)
    expect(queueFillRounds(0, { perHandle: 2 })).toBe(2)
    expect(queueFillRounds(0, { upToTarget: true })).toBe(QUEUE_TARGET_PER_HANDLE)
  })

  it('skips an empty tweets slot to Instagram', () => {
    expect(nextQueueSlotAfter('tweets')).toBe('instagram')
    expect(nextQueueSlotAfter('instagram')).toBe('video')
  })

  it('replaces a rejected draft with the same archive desk', () => {
    expect(queueReplaceSlot('tweets')).toBe('tweets')
    expect(queueReplaceSlot('instagram')).toBe('instagram')
    expect(queueReplaceSlot('grid')).toBeUndefined()
    expect(queueReplaceSlot(null)).toBeUndefined()
  })

  it('fills the thinnest folder first so Yes/No cannot starve a desk', () => {
    expect(thinnestQueueSlot({ tweets: 11, instagram: 14, video: 39, words: 16, images: 34 })).toBe('tweets')
    expect(thinnestQueueSlot({ tweets: 40, instagram: 40, video: 40, words: 40, images: 40 })).toBeUndefined()
  })

  it('picks a radio at random and caps the drip', () => {
    expect(QUEUE_DRIP_CAP).toBe(220)
    expect(pickRandomQueueHandle(() => 0)).toBe('followsophia')
    expect(pickRandomQueueHandle(() => 0.99)).toBe('dienew')
    expect(QUEUE_HANDLES).toContain(pickRandomQueueHandle())
  })

  it('recalls a live post onto the desk under its poster, or pieratt', () => {
    expect(queueFromForRecall('dienew')).toBe('dienew')
    expect(queueFromForRecall('followsophia')).toBe('followsophia')
    expect(queueFromForRecall('pieratt')).toBe('pieratt')
    expect(queueFromForRecall('albert')).toBe('pieratt')
    expect(queueFromForRecall(null, 'dienew')).toBe('dienew')
  })
})
