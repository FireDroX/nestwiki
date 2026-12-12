import { type RefObject, useEffect, useRef } from 'react'
import { SOURCE_LINE_ATTRIBUTE, SOURCE_LINE_END_ATTRIBUTE } from '#lib/markdown-source-lines'
import {
  isHiddenPreviewText,
  measureVisibleAnchors,
  type PreviewAnchor,
  previewOffsetForLine,
  selectionFocusOffset,
  sourceLineAtOffset,
} from '#utils/editor-preview-sync'
import {
  alignVisibleText,
  blockSourceSlice,
  caretPositionFromValue,
  findContainingAnchorIndex,
  type RenderedMatch,
  visibleSourceText,
} from '#utils/markdown-caret-mapping'

interface AnchorElement {
  element: HTMLElement
  line: number
  endLine: number
}

const BOTTOM_TOLERANCE_PX = 2
const CARET_MARGIN_PX = 24
const CARET_LEFT_GAP_PX = 6
const CARET_HALF_WIDTH_PX = 1
const CARET_WIDTH_PX = 2
const DEFAULT_LINE_HEIGHT_PX = 22
const MIRRORED_STYLES = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'tabSize',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
] as const

interface UseEditorPreviewSyncOptions {
  textareaRef: RefObject<HTMLTextAreaElement | null>
  previewRef: RefObject<HTMLElement | null>
  caretRef: RefObject<HTMLElement | null>
  enabled: boolean
  content: string
}

interface CaretBox {
  left: number
  top: number
  height: number
}

interface LineTopsCache {
  value: string
  width: number
  tops: number[]
}

function measureLineTops(textarea: HTMLTextAreaElement): LineTopsCache {
  const value = textarea.value
  const width = textarea.clientWidth
  const computed = getComputedStyle(textarea)
  const mirror = document.createElement('div')
  mirror.setAttribute('aria-hidden', 'true')
  for (const property of MIRRORED_STYLES) {
    mirror.style[property] = computed[property]
  }
  Object.assign(mirror.style, {
    position: 'absolute',
    visibility: 'hidden',
    top: '0',
    left: '-9999px',
    boxSizing: 'border-box',
    width: `${width}px`,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  })
  const fragment = document.createDocumentFragment()
  for (const line of value.split('\n')) {
    const row = document.createElement('div')
    row.textContent = line === '' ? ' ' : line
    fragment.appendChild(row)
  }
  mirror.appendChild(fragment)
  document.body.appendChild(mirror)
  const tops = Array.from(mirror.children, (row) => (row as HTMLElement).offsetTop)
  tops.push(mirror.scrollHeight)
  mirror.remove()
  return { value, width, tops }
}

function hasBox(element: Element): boolean {
  return element.getClientRects().length > 0
}

function collectAnchorElements(container: HTMLElement): AnchorElement[] {
  const entries: AnchorElement[] = []
  container.querySelectorAll<HTMLElement>(`[${SOURCE_LINE_ATTRIBUTE}]`).forEach((element) => {
    const line = Number(element.getAttribute(SOURCE_LINE_ATTRIBUTE))
    const endLine = Number(element.getAttribute(SOURCE_LINE_END_ATTRIBUTE) ?? line)
    if (Number.isFinite(line)) {
      entries.push({ element, line, endLine: Number.isFinite(endLine) ? endLine : line })
    }
  })
  return entries.sort((a, b) => a.line - b.line)
}

function measureAnchors(container: HTMLElement, entries: AnchorElement[]): PreviewAnchor[] {
  const containerTop = container.getBoundingClientRect().top
  return measureVisibleAnchors(entries, ({ element }) => {
    if (!hasBox(element)) {
      return null
    }
    const rect = element.getBoundingClientRect()
    return { top: rect.top - containerTop + container.scrollTop, height: rect.height }
  })
}

function visibleTarget(element: HTMLElement, preview: HTMLElement): HTMLElement {
  let target = element
  while (!hasBox(target) && target.parentElement && target !== preview) {
    target = target.parentElement
  }
  if (target instanceof HTMLDetailsElement && !target.open) {
    return target.querySelector<HTMLElement>(':scope > summary') ?? target
  }
  return target
}

function collectOwnTextNodes(block: HTMLElement): Text[] {
  const nodes: Text[] = []
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement
    if (node.data.length === 0 || !parent || parent.closest(`[${SOURCE_LINE_ATTRIBUTE}]`) !== block) {
      continue
    }
    if (!isHiddenPreviewText(parent) && hasBox(parent)) {
      nodes.push(node)
    }
  }
  return nodes
}

function characterEdge(
  node: Text,
  offset: number,
  side: RenderedMatch['side'],
): { x: number; top: number; height: number } | null {
  const range = document.createRange()
  const before = side === 'before'
  range.setStart(node, before ? offset : Math.max(0, offset - 1))
  range.setEnd(node, before ? Math.min(offset + 1, node.length) : offset)
  const rects = range.getClientRects()
  if (rects.length === 0) {
    return null
  }
  const rect = before ? rects[0] : rects[rects.length - 1]
  return rect.height > 0 ? { x: before ? rect.left : rect.right, top: rect.top, height: rect.height } : null
}

function previewLineHeight(preview: HTMLElement): number {
  const parsed = parseFloat(getComputedStyle(preview).lineHeight)
  return Number.isFinite(parsed) ? parsed : DEFAULT_LINE_HEIGHT_PX
}

export function useEditorPreviewSync({ textareaRef, previewRef, caretRef, enabled, content }: UseEditorPreviewSyncOptions) {
  const invalidateAnchorsRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const textarea = textareaRef.current
    const preview = previewRef.current
    const caret = caretRef.current
    if (!enabled || !textarea || !preview || !caret) {
      return
    }

    let frame = 0
    let scrollPending = false
    let caretPending = false
    let anchorElements: AnchorElement[] | null = null
    let lineTopsCache: LineTopsCache | null = null

    function getAnchorElements(): AnchorElement[] {
      if (!anchorElements) {
        anchorElements = collectAnchorElements(preview!)
      }
      return anchorElements
    }

    function getLineTops(): number[] {
      const stale =
        !lineTopsCache || lineTopsCache.value !== textarea!.value || lineTopsCache.width !== textarea!.clientWidth
      if (stale) {
        lineTopsCache = measureLineTops(textarea!)
      }
      return lineTopsCache!.tops
    }

    function hideCaret() {
      caret!.removeAttribute('data-visible')
    }

    function syncScroll() {
      const maxPreviewScroll = preview!.scrollHeight - preview!.clientHeight
      const { scrollTop, clientHeight, scrollHeight } = textarea!
      if (scrollTop <= 0) {
        preview!.scrollTop = 0
        return
      }
      if (scrollHeight - scrollTop - clientHeight <= BOTTOM_TOLERANCE_PX) {
        preview!.scrollTop = maxPreviewScroll
        return
      }
      const topLine = sourceLineAtOffset(getLineTops(), scrollTop)
      const anchors = measureAnchors(preview!, getAnchorElements())
      preview!.scrollTop = Math.min(previewOffsetForLine(anchors, topLine), maxPreviewScroll)
    }

    function blockLeftOffset(block: HTMLElement | null): number {
      const previewRect = preview!.getBoundingClientRect()
      const edge = block
        ? block.getBoundingClientRect().left - previewRect.left + preview!.scrollLeft
        : parseFloat(getComputedStyle(preview!).paddingLeft)
      return Math.max(0, edge - CARET_LEFT_GAP_PX)
    }

    function blockFallbackPosition(block: HTMLElement | null, line: number): CaretBox {
      const anchors = measureAnchors(preview!, getAnchorElements())
      return {
        left: blockLeftOffset(block),
        top: previewOffsetForLine(anchors, line),
        height: previewLineHeight(preview!),
      }
    }

    function characterPosition(entry: AnchorElement, line: number, column: number): CaretBox | null {
      const nodes = collectOwnTextNodes(entry.element)
      const slice = blockSourceSlice(textarea!.value, entry.line, line, column)
      const match = alignVisibleText(
        nodes.map((node) => node.data),
        visibleSourceText(slice),
      )
      if (!match) {
        return null
      }
      const edge = characterEdge(nodes[match.segment], match.offset, match.side)
      if (!edge) {
        return null
      }
      const previewRect = preview!.getBoundingClientRect()
      const blockRect = entry.element.getBoundingClientRect()
      const minLeft = blockRect.left - previewRect.left + preview!.scrollLeft
      const maxLeft = Math.max(minLeft, blockRect.right - previewRect.left + preview!.scrollLeft - CARET_WIDTH_PX)
      const left = edge.x - previewRect.left + preview!.scrollLeft - CARET_HALF_WIDTH_PX
      return {
        left: Math.max(0, Math.min(Math.max(left, minLeft), maxLeft)),
        top: edge.top - previewRect.top + preview!.scrollTop,
        height: edge.height,
      }
    }

    function hiddenBlockPosition(element: HTMLElement): CaretBox {
      const target = visibleTarget(element, preview!)
      const previewRect = preview!.getBoundingClientRect()
      return {
        left: blockLeftOffset(target),
        top: target.getBoundingClientRect().top - previewRect.top + preview!.scrollTop,
        height: previewLineHeight(preview!),
      }
    }

    function computeCaretBox(): CaretBox {
      const focus = selectionFocusOffset(textarea!.selectionStart, textarea!.selectionEnd, textarea!.selectionDirection)
      const { line, column } = caretPositionFromValue(textarea!.value, focus)
      const entries = getAnchorElements()
      const index = findContainingAnchorIndex(entries, line)
      if (index < 0) {
        return blockFallbackPosition(null, line)
      }
      const { element } = entries[index]
      if (!hasBox(element)) {
        return hiddenBlockPosition(element)
      }
      return characterPosition(entries[index], line, column) ?? blockFallbackPosition(element, line)
    }

    function updateCaret() {
      if (document.activeElement !== textarea) {
        hideCaret()
        return
      }
      const { left, top, height: lineHeight } = computeCaretBox()

      caret!.style.transform = `translate(${left}px, ${top}px)`
      caret!.style.height = `${lineHeight}px`
      caret!.setAttribute('data-visible', 'true')

      const visibleTop = preview!.scrollTop
      const visibleBottom = visibleTop + preview!.clientHeight
      if (top < visibleTop + CARET_MARGIN_PX) {
        preview!.scrollTop = Math.max(0, top - CARET_MARGIN_PX)
      } else if (top + lineHeight > visibleBottom - CARET_MARGIN_PX) {
        preview!.scrollTop = top + lineHeight + CARET_MARGIN_PX - preview!.clientHeight
      }
    }

    function flush() {
      frame = 0
      if (scrollPending) {
        scrollPending = false
        syncScroll()
      }
      if (caretPending) {
        caretPending = false
        updateCaret()
      }
    }

    function schedule() {
      if (frame === 0) {
        frame = requestAnimationFrame(flush)
      }
    }

    function onScroll() {
      scrollPending = true
      schedule()
    }

    function onCaretMove() {
      caretPending = true
      schedule()
    }

    function onSelectionChange() {
      if (document.activeElement === textarea) {
        onCaretMove()
      }
    }

    function onBlur() {
      caretPending = false
      hideCaret()
    }

    function onResize() {
      lineTopsCache = null
      scrollPending = true
      schedule()
    }

    invalidateAnchorsRef.current = () => {
      anchorElements = null
      onCaretMove()
    }

    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(textarea)

    textarea.addEventListener('scroll', onScroll, { passive: true })
    for (const eventName of ['input', 'focus', 'click', 'keyup'] as const) {
      textarea.addEventListener(eventName, onCaretMove)
    }
    textarea.addEventListener('blur', onBlur)
    document.addEventListener('selectionchange', onSelectionChange)

    onCaretMove()

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      textarea.removeEventListener('scroll', onScroll)
      for (const eventName of ['input', 'focus', 'click', 'keyup'] as const) {
        textarea.removeEventListener(eventName, onCaretMove)
      }
      textarea.removeEventListener('blur', onBlur)
      document.removeEventListener('selectionchange', onSelectionChange)
      invalidateAnchorsRef.current = null
      hideCaret()
    }
  }, [enabled, textareaRef, previewRef, caretRef])

  useEffect(() => {
    invalidateAnchorsRef.current?.()
  }, [content])
}
