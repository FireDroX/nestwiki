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
    const fallbackClassName = cn(
      'flex flex-col items-center justify-center gap-1 bg-muted p-2 text-muted-foreground',
      className,
    )
    const fallbackContent = (
      <>
        <FileText className="size-8" />
        <span className="w-full truncate text-center text-xs">{filename}</span>
      </>
    )
    if (!interactive) {
      return (
        <span title={filename} className={fallbackClassName}>
          {fallbackContent}
        </span>
      )
    }
    return (
      <button type="button" onClick={openInNewTab} title={filename} className={fallbackClassName}>
        {fallbackContent}
      </button>
    )
  }

  if (interactive && printMode) {
    return <PdfPrintPages key={url} url={url} filename={filename} />
  }

  if (interactive) {
    return (
      <span title={filename} className={cn('block overflow-hidden', className)}>
        <iframe
          src={`${url}#toolbar=0&page=1`}
          title={filename}
          onError={() => setFailed(true)}
          className="h-full w-full border-0"
        />
      </span>
    )
  }

  return (
    <span title={filename} className={cn('block overflow-hidden', className)}>
      <iframe
        src={`${url}#toolbar=0&page=1`}
        title={filename}
        tabIndex={-1}
        onError={() => setFailed(true)}
        className="pointer-events-none h-full w-full border-0"
      />
    </span>
  )
}
