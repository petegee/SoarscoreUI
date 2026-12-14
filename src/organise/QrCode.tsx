// A QR code as inline SVG (score-cards-print.md WI-2), so it prints crisp at
// any size with no image to fetch. `qrcode-generator` has no dependencies.

import qrcode from 'qrcode-generator'
import { useMemo } from 'react'

/** The dark modules of the code as one SVG path, and its side in modules, quiet zone included. */
function draw(text: string): { path: string; side: number } {
  const code = qrcode(0, 'M')
  code.addData(text)
  code.make()
  const size = code.getModuleCount()
  const quiet = 2
  let path = ''
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (code.isDark(row, col)) path += `M${col + quiet} ${row + quiet}h1v1h-1z`
    }
  }
  return { path, side: size + quiet * 2 }
}

/** The text as a QR code; drawn as one path of dark modules, with the quiet zone included. */
export function QrCode({ text, label }: { text: string; label: string }) {
  // A full competition is hundreds of codes: build each once per text.
  const { path, side } = useMemo(() => draw(text), [text])
  return (
    <svg
      className="score-card__qr"
      viewBox={`0 0 ${side} ${side}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect width={side} height={side} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}
