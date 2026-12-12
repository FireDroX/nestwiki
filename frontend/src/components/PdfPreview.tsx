import { useState, type MouseEvent } from 'react'
import { FileText } from 'lucide-react'
import { cn } from '#lib/utils'
import { usePrintMode } from '#lib/print-mode'
import { PdfPrintPages } from './PdfPrintPages'

interface PdfPreviewProps {
  url: string
  filename: string
  className?: string
  interactive?: boolean
}

export function PdfPreview({ url, filename, className, interactive = false }: PdfPreviewProps) {
  const printMode = usePrintMode()
  const [failed, setFailed] = useState(false)

  function openInNewTab(event: MouseEvent) {
    event.stopPropagation()
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (failed) {
    return (
      <button
        type="button"
        onClick={openInNewTab}
        title={filename}
        className={cn(
          'flex flex-col items-center justify-center gap-1 bg-muted p-2 text-muted-foreground',
          className,
        )}
      >
        <FileText className="size-8" />
        <span className="w-full truncate text-center text-xs">{filename}</span>
      </button>
    )
  }

  if (interactive && printMode) {
    return <PdfPrintPages key={url} url={url} filename={filename} />
  }

  if (interactive) {
    return (
      <div title={filename} className={cn('block overflow-hidden', className)}>
        <iframe
          src={`${url}#toolbar=0&page=1`}
          title={filename}
          onError={() => setFailed(true)}
          className="h-full w-full border-0"
        />
      </div>
    )
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={openInNewTab}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          window.open(url, '_blank', 'noopener,noreferrer')
        }
      }}
      title={filename}
      className={cn('block cursor-pointer overflow-hidden', className)}
    >
      <iframe
        src={`${url}#toolbar=0&page=1`}
        title={filename}
        onError={() => setFailed(true)}
        className="pointer-events-none h-full w-full border-0"
      />
    </div>
  )
}
