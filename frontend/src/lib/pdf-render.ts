import type { RenderTask } from 'pdfjs-dist'

const PDF_PRINT_SCALE = 1.5
const MAX_CONCURRENT_RENDERS = 2

let activeRenders = 0
const waitingRenders: Array<() => void> = []
let pdfjsLoading: Promise<typeof import('pdfjs-dist')> | null = null

function loadPdfjs(): Promise<typeof import('pdfjs-dist')> {
  pdfjsLoading ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
    .then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      return pdfjs
    })
    .catch((error: unknown) => {
      pdfjsLoading = null
      throw error
    })
  return pdfjsLoading
}

function isApiUrl(url: string): boolean {
  try {
    const apiOrigin = new URL(import.meta.env.VITE_API_URL, window.location.origin).origin
    return new URL(url, window.location.origin).origin === apiOrigin
  } catch {
    return false
  }
}

function abortError(signal?: AbortSignal): unknown {
  return signal?.reason ?? new DOMException('Aborted', 'AbortError')
}

function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError(signal))
    if (signal.aborted) {
      onAbort()
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

function acquireRenderSlot(signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted()
  if (activeRenders < MAX_CONCURRENT_RENDERS) {
    activeRenders += 1
    return Promise.resolve()
  }
  return new Promise((resolve, reject) => {
    const grant = () => {
      signal?.removeEventListener('abort', cancel)
      resolve()
    }
    const cancel = () => {
      const index = waitingRenders.indexOf(grant)
      if (index !== -1) {
        waitingRenders.splice(index, 1)
      }
      reject(abortError(signal))
    }
    waitingRenders.push(grant)
    signal?.addEventListener('abort', cancel, { once: true })
  })
}

function releaseRenderSlot() {
  const next = waitingRenders.shift()
  if (next) {
    next()
  } else {
    activeRenders -= 1
  }
}

function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0
  canvas.height = 0
}

async function renderDocument(url: string, signal?: AbortSignal): Promise<string[]> {
  const pdfjs = await loadPdfjs()
  signal?.throwIfAborted()

  const loadingTask = pdfjs.getDocument({
    url,
    withCredentials: isApiUrl(url),
    disableRange: true,
    disableStream: true,
  })
  let renderTask: RenderTask | null = null
  const stop = () => {
    renderTask?.cancel()
    void loadingTask.destroy()
  }
  signal?.addEventListener('abort', stop, { once: true })
  try {
    const pdf = await untilAborted(loadingTask.promise, signal)
    const images: string[] = []
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal?.throwIfAborted()
      const page = await untilAborted(pdf.getPage(number), signal)
      const viewport = page.getViewport({ scale: PDF_PRINT_SCALE })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      try {
        renderTask = page.render({ canvas, viewport })
        await untilAborted(renderTask.promise, signal)
        images.push(canvas.toDataURL('image/png'))
      } finally {
        renderTask = null
        releaseCanvas(canvas)
        page.cleanup()
      }
    }
    return images
  } finally {
    signal?.removeEventListener('abort', stop)
    void loadingTask.destroy()
  }
}

export async function renderPdfPages(url: string, signal?: AbortSignal): Promise<string[]> {
  await acquireRenderSlot(signal)
  try {
    return await renderDocument(url, signal)
  } finally {
    releaseRenderSlot()
  }
}
