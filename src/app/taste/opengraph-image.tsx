import { ImageResponse } from 'next/og'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Taste.Tennis — how tasteful?'

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#000',
          color: '#fff',
          fontFamily: 'Helvetica, Arial, sans-serif',
        }}
      >
        <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: 12 }}>TASTE.TENNIS</div>
        <div style={{ fontSize: 34, color: '#999', marginTop: 30 }}>How tasteful?</div>
        <div style={{ fontSize: 22, color: '#555', marginTop: 60, letterSpacing: 3 }}>aenternet.com/taste</div>
      </div>
    ),
    size
  )
}
