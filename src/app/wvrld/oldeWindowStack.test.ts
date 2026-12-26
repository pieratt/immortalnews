/** @jest-environment jsdom */

import {
  bringOldeWindowFront,
  oldeTopWindowId,
  oldeWindowZ,
  registerOldeWindow,
  updateOldeWindow,
} from './oldeWindowStack'

describe('oldeWindowStack', () => {
  it('closes the topmost unlocked window on Escape', () => {
    const closed: string[] = []
    const dropA = registerOldeWindow({ id: 'about', close: () => closed.push('about'), locked: false })
    const dropB = registerOldeWindow({ id: 'settings', close: () => closed.push('settings'), locked: false })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toEqual(['settings'])
    dropB()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toEqual(['settings', 'about'])
    dropA()
  })

  it('skips an ESC-locked window and raises z-order on focus', () => {
    const closed: string[] = []
    let dropAdd: () => void
    const dropAbout = registerOldeWindow({
      id: 'about',
      close: () => closed.push('about'),
      locked: true,
    })
    dropAdd = registerOldeWindow({
      id: 'add',
      close: () => {
        closed.push('add')
        dropAdd()
      },
      locked: false,
    })
    expect(oldeWindowZ('add')).toBeGreaterThan(oldeWindowZ('about'))
    bringOldeWindowFront('about')
    expect(oldeWindowZ('about')).toBeGreaterThan(oldeWindowZ('add'))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toEqual(['add'])
    updateOldeWindow('about', { locked: false })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toEqual(['add', 'about'])
    dropAbout()
  })

  it('names the frontmost unlocked window', () => {
    const dropAbout = registerOldeWindow({ id: 'about', close: () => {}, locked: true })
    const dropSources = registerOldeWindow({ id: 'sources', close: () => {}, locked: false })
    expect(oldeTopWindowId()).toBe('sources')
    updateOldeWindow('sources', { locked: true })
    expect(oldeTopWindowId()).toBeNull()
    dropSources()
    dropAbout()
  })
})
