const PDF_PRINT_SCALE = 1.5

function isApiUrl(url: string): boolean {
  try {
    const apiOrigin = new URL(import.meta.env.VITE_API_URL, window.location.origin).origin
    return new URL(url, window.location.origin).origin === apiOrigin
  } catch {
    return false
  }
}

export async function renderPdfPages(url: string, signal?: AbortSignal): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist')
  const { default: workerSrc } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

  const loadingTask = pdfjs.getDocument({
    url,
    withCredentials: isApiUrl(url),
    disableRange: true,
    disableStream: true,
  })
  try {
    const pdf = await loadingTask.promise
    const images: string[] = []
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal?.throwIfAborted()
      const page = await pdf.getPage(number)
      const viewport = page.getViewport({ scale: PDF_PRINT_SCALE })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
      images.push(canvas.toDataURL('image/png'))
    }
    return images
  } finally {
    void loadingTask.destroy()
  }
}
