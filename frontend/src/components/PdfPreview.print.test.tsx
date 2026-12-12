import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setPrintMode } from '#lib/print-mode'
import { PdfPreview } from './PdfPreview'

const pdfRender = vi.hoisted(() => ({ renderPdfPages: vi.fn() }))
vi.mock('#lib/pdf-render', () => pdfRender)

const URL = 'http://localhost:3000/api/media/1/raw/report.pdf'

describe('PdfPreview', () => {
  beforeEach(() => {
    setPrintMode(false)
    pdfRender.renderPdfPages.mockReset()
  })

  afterEach(() => setPrintMode(false))

  it('keeps the fixed-height first-page iframe on screen', () => {
    const { container } = render(<PdfPreview url={URL} filename="report.pdf" interactive className="h-[28rem]" />)
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe(`${URL}#toolbar=0&page=1`)
    expect(container.firstElementChild?.className).toContain('h-[28rem]')
    expect(pdfRender.renderPdfPages).not.toHaveBeenCalled()
  })

  it('renders every page as an image in print mode, pending until they are ready', async () => {
    let finish: (pages: string[]) => void = () => {}
    pdfRender.renderPdfPages.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    act(() => setPrintMode(true))
    const { container } = render(<PdfPreview url={URL} filename="report.pdf" interactive />)

    expect(container.querySelector('[data-print-pending]')).not.toBeNull()
    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.getByRole('link').getAttribute('href')).toBe(URL)

    await act(async () => finish(['data:1', 'data:2', 'data:3', 'data:4', 'data:5']))
    expect(container.querySelectorAll('img')).toHaveLength(5)
    expect(container.querySelector('[data-print-pending]')).toBeNull()
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('falls back to the file name and a link when rendering fails', async () => {
    pdfRender.renderPdfPages.mockRejectedValue(new Error('boom'))
    act(() => setPrintMode(true))
    const { container } = render(<PdfPreview url={URL} filename="report.pdf" interactive />)

    await vi.waitFor(() => expect(container.querySelector('[data-print-pending]')).toBeNull())
    expect(screen.getByRole('link').getAttribute('href')).toBe(URL)
    expect(screen.getByText('report.pdf')).toBeTruthy()
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('lets a click on the thumbnail reach the enclosing button', () => {
    const onClick = vi.fn()
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const { container } = render(
      <button type="button" onClick={onClick}>
        <PdfPreview url={URL} filename="report.pdf" className="h-20" />
      </button>,
    )
    act(() => container.querySelector<HTMLElement>('button > span')?.click())
    expect(onClick).toHaveBeenCalledOnce()
    expect(open).not.toHaveBeenCalled()
    open.mockRestore()
  })

  it('keeps the thumbnail iframe in print mode', () => {
    act(() => setPrintMode(true))
    const { container } = render(<PdfPreview url={URL} filename="report.pdf" className="h-20" />)
    expect(container.querySelector('iframe')).not.toBeNull()
    expect(pdfRender.renderPdfPages).not.toHaveBeenCalled()
  })

  it('aborts the render on unmount', () => {
    pdfRender.renderPdfPages.mockReturnValue(new Promise(() => {}))
    act(() => setPrintMode(true))
    const { unmount } = render(<PdfPreview url={URL} filename="report.pdf" interactive />)
    const signal = pdfRender.renderPdfPages.mock.calls[0][1] as AbortSignal
    unmount()
    expect(signal.aborted).toBe(true)
  })
})
