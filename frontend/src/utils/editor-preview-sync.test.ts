import { describe, expect, it } from 'vitest'
import {
  findAnchorIndex,
  isHiddenPreviewText,
  measureVisibleAnchors,
  selectionFocusOffset,
  previewOffsetForLine,
  sourceLineAtOffset,
  type PreviewAnchor,
} from './editor-preview-sync'

const anchors: PreviewAnchor[] = [
  { line: 3, endLine: 3, top: 20, height: 40 },
  { line: 5, endLine: 8, top: 100, height: 200 },
  { line: 12, endLine: 12, top: 400, height: 30 },
]

describe('findAnchorIndex', () => {
  it('returns the last index whose line is at most the target', () => {
    expect(findAnchorIndex([3, 5, 12], 2)).toBe(-1)
    expect(findAnchorIndex([3, 5, 12], 5)).toBe(1)
    expect(findAnchorIndex([3, 5, 12], 11)).toBe(1)
    expect(findAnchorIndex([3, 5, 12], 40)).toBe(2)
    expect(findAnchorIndex([], 1)).toBe(-1)
  })
})

describe('previewOffsetForLine', () => {
  it('returns 0 without anchors', () => {
    expect(previewOffsetForLine([], 10)).toBe(0)
  })

  it('interpolates from the top before the first anchor', () => {
    expect(previewOffsetForLine(anchors, 1)).toBe(0)
    expect(previewOffsetForLine(anchors, 2)).toBe(10)
  })

  it('returns the block top at its first line', () => {
    expect(previewOffsetForLine(anchors, 5)).toBe(100)
  })

  it('interpolates inside a multi-line block', () => {
    expect(previewOffsetForLine(anchors, 7)).toBe(200)
    expect(previewOffsetForLine(anchors, 6.5)).toBe(175)
  })

  it('interpolates across the gap between blocks', () => {
    expect(previewOffsetForLine(anchors, 4)).toBe(60)
    expect(previewOffsetForLine(anchors, 9)).toBe(300)
    expect(previewOffsetForLine(anchors, 10.5)).toBe(300 + 100 * 0.5)
  })

  it('stays at the end of the last block after it', () => {
    expect(previewOffsetForLine(anchors, 12)).toBe(400)
    expect(previewOffsetForLine(anchors, 50)).toBe(430)
  })
})

describe('sourceLineAtOffset', () => {
  const lineTops = [16, 36, 76, 96]

  it('maps offsets to fractional source lines', () => {
    expect(sourceLineAtOffset(lineTops, 0)).toBe(1)
    expect(sourceLineAtOffset(lineTops, 16)).toBe(1)
    expect(sourceLineAtOffset(lineTops, 26)).toBe(1.5)
    expect(sourceLineAtOffset(lineTops, 56)).toBe(2.5)
    expect(sourceLineAtOffset(lineTops, 500)).toBe(3)
  })

  it('returns line 1 without lines', () => {
    expect(sourceLineAtOffset([], 10)).toBe(1)
  })
})

describe('measureVisibleAnchors', () => {
  it('drops entries without a box and keeps the order', () => {
    const entries = [
      { line: 1, endLine: 1, id: 'a' },
      { line: 3, endLine: 5, id: 'hidden' },
      { line: 7, endLine: 7, id: 'b' },
    ]
    const result = measureVisibleAnchors(entries, (entry) =>
      entry.id === 'hidden' ? null : { top: entry.line * 10, height: 5 },
    )
    expect(result).toEqual([
      { line: 1, endLine: 1, top: 10, height: 5 },
      { line: 7, endLine: 7, top: 70, height: 5 },
    ])
  })
})

describe('isHiddenPreviewText', () => {
  function render(): HTMLElement {
    const root = document.createElement('div')
    root.innerHTML =
      '<span class="katex"><span class="katex-mathml"><math><annotation>x^2</annotation></math></span>' +
      '<span class="katex-html" aria-hidden="true"><span class="mord">x</span></span></span>' +
      '<span class="other" aria-hidden="true">#</span><span class="plain">text</span>'
    return root
  }

  it('hides the KaTeX MathML and unrelated aria-hidden text', () => {
    const root = render()
    expect(isHiddenPreviewText(root.querySelector('annotation')!)).toBe(true)
    expect(isHiddenPreviewText(root.querySelector('.other')!)).toBe(true)
  })

  it('keeps the visible KaTeX rendering and plain text', () => {
    const root = render()
    expect(isHiddenPreviewText(root.querySelector('.mord')!)).toBe(false)
    expect(isHiddenPreviewText(root.querySelector('.katex-html')!)).toBe(false)
    expect(isHiddenPreviewText(root.querySelector('.plain')!)).toBe(false)
  })
})

describe('selectionFocusOffset', () => {
  it('follows the end of a forward selection', () => {
    expect(selectionFocusOffset(2, 9, 'forward')).toBe(9)
  })

  it('follows the start of a backward selection', () => {
    expect(selectionFocusOffset(2, 9, 'backward')).toBe(2)
  })

  it('falls back to the end without direction', () => {
    expect(selectionFocusOffset(2, 9, 'none')).toBe(9)
    expect(selectionFocusOffset(2, 9, undefined)).toBe(9)
  })
})
