import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FileText } from 'lucide-react'
import { renderPdfPages } from '#lib/pdf-render'

interface PdfPrintPagesProps {
  url: string
  filename: string
}

type PdfPrintState =
  | { status: 'loading' }
  | { status: 'ready'; pages: string[] }
  | { status: 'failed' }

export function PdfPrintPages({ url, filename }: PdfPrintPagesProps) {
  const { t } = useTranslation()
  const [state, setState] = useState<PdfPrintState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    renderPdfPages(url, controller.signal)
      .then((pages) => {
        if (!controller.signal.aborted) {
          setState(pages.length > 0 ? { status: 'ready', pages } : { status: 'failed' })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: 'failed' })
        }
      })
    return () => controller.abort()
  }, [url])

  if (state.status === 'ready') {
    return (
      <span data-slot="pdf-print" className="my-2 block space-y-2">
        {state.pages.map((page, index) => (
          <img
            key={index}
            src={page}
            alt={t('printView.pdfPageAlt', { filename, page: index + 1 })}
            className="block h-auto w-full"
          />
        ))}
      </span>
    )
  }

  const pending = state.status === 'loading'
  return (
    <span
      data-slot="pdf-print"
      data-print-pending={pending ? '' : undefined}
      className="my-2 flex flex-col gap-1 rounded-md border p-3 text-sm"
    >
      <span className="flex items-center gap-2 font-medium">
        <FileText className="size-4" />
        {filename}
      </span>
      {!pending && (
        <>
          <span>{t('printView.pdfUnavailable')}</span>
          <a href={url} className="break-all underline">
            {url}
          </a>
        </>
      )}
    </span>
  )
}
