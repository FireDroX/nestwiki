import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderPdfPages } from './pdf-render'

const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}))
vi.mock('pdfjs-dist', () => pdfjs)
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/worker.js' }))

const destroy = vi.fn()
const cleanup = vi.fn()

function mockDocument(numPages: number) {
  const page = {
    getViewport: () => ({ width: 100, height: 200 }),
    render: () => ({ promise: Promise.resolve() }),
    cleanup,
  }
  pdfjs.getDocument.mockReturnValue({
    promise: Promise.resolve({ numPages, getPage: () => Promise.resolve(page) }),
    destroy,
  })
}

describe('renderPdfPages', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000/api')
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,x')
    destroy.mockReset()
    cleanup.mockReset()
    pdfjs.getDocument.mockReset()
    mockDocument(3)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('returns one image per page, sends credentials to the API only and destroys the task', async () => {
    const pages = await renderPdfPages('http://localhost:3000/api/media/1/raw')
    expect(pages).toHaveLength(3)
    expect(pdfjs.getDocument).toHaveBeenLastCalledWith(expect.objectContaining({ withCredentials: true }))
    expect(destroy).toHaveBeenCalled()
    expect(cleanup).toHaveBeenCalledTimes(3)

    await renderPdfPages('https://example.com/file.pdf')
    expect(pdfjs.getDocument).toHaveBeenLastCalledWith(expect.objectContaining({ withCredentials: false }))
  })

  it('stops when aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(renderPdfPages('http://localhost:3000/api/media/1/raw', controller.signal)).rejects.toThrow()
    expect(pdfjs.getDocument).not.toHaveBeenCalled()
  })

  it('renders one document at a time', async () => {
    let releaseFirst: () => void = () => {}
    const firstPage = {
      getViewport: () => ({ width: 100, height: 200 }),
      render: () => ({ promise: new Promise<void>((resolve) => (releaseFirst = resolve)) }),
      cleanup,
    }
    pdfjs.getDocument.mockReturnValueOnce({
      promise: Promise.resolve({ numPages: 1, getPage: () => Promise.resolve(firstPage) }),
      destroy,
    })

    const first = renderPdfPages('http://localhost:3000/api/media/1/raw')
    const second = renderPdfPages('http://localhost:3000/api/media/2/raw')
    await vi.waitFor(() => expect(pdfjs.getDocument).toHaveBeenCalledTimes(1))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(pdfjs.getDocument).toHaveBeenCalledTimes(1)

    releaseFirst()
    await expect(first).resolves.toHaveLength(1)
    await expect(second).resolves.toHaveLength(3)
    expect(pdfjs.getDocument).toHaveBeenCalledTimes(2)
  })
})
