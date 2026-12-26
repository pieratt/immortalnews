'use client'

import { useState } from 'react'
import {
  copyWvrldErrorReport,
  type WvrldErrorReport,
} from '@/lib/wvrldErrorReport'

export default function CopyErrorButton({
  report,
  className,
}: {
  report: WvrldErrorReport
  className?: string
}) {
  const [copied, setCopied] = useState(false)

  return (
    <button
      type="button"
      className={className}
      title="Copy a debug report (attempt, model, page) to share"
      onClick={() => {
        copyWvrldErrorReport(report).then(() => {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 2000)
        }).catch(() => undefined)
      }}
    >
      {copied ? 'Copied' : 'Copy error'}
    </button>
  )
}
