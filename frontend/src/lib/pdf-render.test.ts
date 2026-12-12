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

  it('renders at most two documents at a time', async () => {
    const releases: Array<() => void> = []
    const pendingPage = {
      getViewport: () => ({ width: 100, height: 200 }),
      render: () => ({ promise: new Promise<void>((resolve) => releases.push(resolve)), cancel: vi.fn() }),
      cleanup,
    }
    const pendingDocument = () => ({
      promise: Promise.resolve({ numPages: 1, getPage: () => Promise.resolve(pendingPage) }),
      destroy,
    })
    pdfjs.getDocument.mockReturnValueOnce(pendingDocument()).mockReturnValueOnce(pendingDocument())

    const first = renderPdfPages('http://localhost:3000/api/media/1/raw')
    const second = renderPdfPages('http://localhost:3000/api/media/2/raw')
    const third = renderPdfPages('http://localhost:3000/api/media/3/raw')
    await vi.waitFor(() => expect(releases).toHaveLength(2))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(pdfjs.getDocument).toHaveBeenCalledTimes(2)

    releases[0]()
    await expect(first).resolves.toHaveLength(1)
    await expect(third).resolves.toHaveLength(3)
    releases[1]()
    await expect(second).resolves.toHaveLength(1)
  })

  it('cancels a stalled download on abort and frees its slot', async () => {
    let failLoad: (error: Error) => void = () => {}
    const stalledDestroy = vi.fn(() => failLoad(new Error('destroyed')))
    pdfjs.getDocument.mockReturnValueOnce({
      promise: new Promise((_, reject) => (failLoad = reject)),
      destroy: stalledDestroy,
    })
    const controller = new AbortController()

    const stalled = renderPdfPages('http://localhost:3000/api/media/1/raw', controller.signal)
    await vi.waitFor(() => expect(pdfjs.getDocument).toHaveBeenCalledTimes(1))
    controller.abort()

    await expect(stalled).rejects.toThrow()
    expect(stalledDestroy).toHaveBeenCalled()
    await expect(renderPdfPages('http://localhost:3000/api/media/2/raw')).resolves.toHaveLength(3)
    await expect(renderPdfPages('http://localhost:3000/api/media/3/raw')).resolves.toHaveLength(3)
  })
})
