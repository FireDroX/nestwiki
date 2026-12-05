import { describe, expect, it } from 'vitest'
import { isPdfLink } from './markdown-pdf'

const ID = '123e4567-e89b-12d3-a456-426614174000'
const RAW = `/api/media/${ID}/raw`

describe('isPdfLink', () => {
  it('recognises a bare raw link whose text ends with .pdf', () => {
    expect(isPdfLink(RAW, 'rapport.pdf')).toBe(true)
  })

  it('ignores the case of the text extension', () => {
    expect(isPdfLink(RAW, 'RAPPORT.PDF')).toBe(true)
  })

  it('treats a bare raw link with another text as a plain link', () => {
    expect(isPdfLink(RAW, 'le rapport')).toBe(false)
  })

  it('recognises a named raw link whatever the text', () => {
    expect(isPdfLink(`${RAW}/rapport.pdf`, 'le rapport')).toBe(true)
  })

  it('recognises an encoded name with an upper-case extension', () => {
    expect(isPdfLink(`${RAW}/Rapport%20final.PDF`, 'le rapport')).toBe(true)
  })

  it('rejects a non PDF file', () => {
    expect(isPdfLink(`${RAW}/photo.png`, 'photo.png')).toBe(false)
  })

  it('handles absolute URLs with a query string', () => {
    expect(isPdfLink(`https://wiki.example${RAW}?x=1`, 'a.pdf')).toBe(true)
  })

  it('rejects a non media URL with a pdf text', () => {
    expect(isPdfLink('https://x.test/doc', 'doc.pdf')).toBe(false)
  })

  it('keeps recognising a plain .pdf path', () => {
    expect(isPdfLink('/files/doc.pdf', 'doc')).toBe(true)
  })
})
