import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mediaInsertUrl, mediaRawFileUrl } from './media'

const BASE = 'http://localhost:3000/api/media/abc/raw'

describe('media urls', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000/api')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('encodes special characters in the file name', () => {
    expect(mediaRawFileUrl('abc', 'Rapport été #1?/(v2).pdf')).toBe(
      `${BASE}/Rapport%20%C3%A9t%C3%A9%20%231%3F%2F%28v2%29.pdf`,
    )
  })

  it('inserts the named url for a pdf', () => {
    expect(mediaInsertUrl({ id: 'abc', filename: 'a b.pdf', mimeType: 'application/pdf' })).toBe(`${BASE}/a%20b.pdf`)
  })

  it('keeps the bare url for images and other files', () => {
    expect(mediaInsertUrl({ id: 'abc', filename: 'a.png', mimeType: 'image/png' })).toBe(BASE)
    expect(mediaInsertUrl({ id: 'abc', filename: 'a.txt', mimeType: 'text/plain' })).toBe(BASE)
  })
})
