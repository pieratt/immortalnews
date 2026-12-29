'use client'

import { useRef, useState } from 'react'
import { IMMORTAL_SHUFFLE_EVENT, type ImmortalRoll } from '@/lib/immortalShuffle'

/** Which of a face's nine places hold a pip, counted across then down. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
}

/** One die, twelve pixels square, drawn on the pixel. */
function Die({ face }: { face: number }) {
  return (
    <svg className="ot-die" viewBox="0 0 12 12" width="12" height="12" shapeRendering="crispEdges" aria-hidden>
      <rect width="12" height="12" fill="currentColor" />
      {PIPS[face].map(at => (
        <rect key={at} x={2 + (at % 3) * 3} y={2 + Math.floor(at / 3) * 3} width="2" height="2" fill="var(--ot-ground)" />
      ))}
    </svg>
  )
}

const face = () => 1 + Math.floor(Math.random() * 6)

/**
 * Two dice that shuffle the page they stand on. The first die says which tumble and
 * never comes up the same twice running; the second gives it its turn.
 * They rattle for a moment, land, and the page follows.
 */
export default function ImmortalDice({ day }: { day: string }) {
  // Until they are thrown they show the date, so the two renderings agree.
  const [faces, setFaces] = useState<[number, number]>(() => [1 + (Number(day.slice(8, 10)) % 6), 1 + (Number(day.slice(5, 7)) % 6)])
  const [rolling, setRolling] = useState(false)
  const last = useRef(0)

  const roll = () => {
    if (rolling) return
    let tumble = face()
    while (tumble === last.current) tumble = face()
    last.current = tumble
    const landed: ImmortalRoll = { tumble, turn: face(), seed: Math.floor(Math.random() * 2 ** 31), day }
    const land = () => {
      setFaces([landed.tumble, landed.turn])
      setRolling(false)
      window.dispatchEvent(new CustomEvent<ImmortalRoll>(IMMORTAL_SHUFFLE_EVENT, { detail: landed }))
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return land()
    setRolling(true)
    let rattles = 0
    const timer = window.setInterval(() => {
      rattles += 1
      if (rattles > 5) {
        window.clearInterval(timer)
        land()
      } else {
        setFaces([face(), face()])
      }
    }, 55)
  }

  return (
    <button type="button" className={`ot-dice${rolling ? ' ot-rolling' : ''}`} onClick={roll} aria-label="Shuffle the page" title="Shuffle the page">
      <Die face={faces[0]} />
      <Die face={faces[1]} />
    </button>
  )
}
