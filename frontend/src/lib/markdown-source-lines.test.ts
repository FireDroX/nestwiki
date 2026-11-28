import { describe, expect, it } from 'vitest'
import type { Element, Root } from 'hast'
import { pickSourceLineProps, rehypeSourceLines } from './markdown-source-lines'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ReactMarkdown from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import remarkGfm from 'remark-gfm'

function element(tagName: string, startLine: number, endLine: number, children: Element[] = []): Element {
  return {
    type: 'element',
    tagName,
    properties: {},
    children,
    position: {
      start: { line: startLine, column: 1, offset: 0 },
      end: { line: endLine, column: 1, offset: 0 },
    },
  }
}

describe('rehypeSourceLines', () => {
  it('sets start and end lines on block elements', () => {
    const paragraph = element('p', 3, 4)
    const tree: Root = { type: 'root', children: [paragraph] }
    rehypeSourceLines()(tree)
    expect(paragraph.properties).toEqual({ dataSourceLine: 3, dataSourceLineEnd: 4 })
  })

  it('skips inline elements nested in a block and elements without position', () => {
    const strong = element('strong', 3, 3)
    const paragraph = element('p', 3, 3, [strong])
    const unpositioned: Element = { type: 'element', tagName: 'p', properties: {}, children: [] }
    const tree: Root = { type: 'root', children: [paragraph, unpositioned] }
    rehypeSourceLines()(tree)
    expect(strong.properties).toEqual({})
    expect(unpositioned.properties).toEqual({})
  })
})

describe('rehypeSourceLines footnotes', () => {
  it.each([
    ['without rehype-raw', [rehypeSourceLines]],
    ['after rehype-raw, which turns data-footnotes into an empty string', [rehypeRaw, rehypeSourceLines]],
  ])('leaves the footnotes section and its content without source lines (%s)', (_label, rehypePlugins) => {
    const html = renderToStaticMarkup(
      createElement(
        ReactMarkdown,
        { remarkPlugins: [remarkGfm], rehypePlugins: rehypePlugins as never },
        'Para[^1]\n\n[^1]: note\n',
      ),
    )
    const container = document.createElement('div')
    container.innerHTML = html
    expect(container.querySelector('p')?.hasAttribute('data-source-line')).toBe(true)
    const section = container.querySelector('section[data-footnotes]')!
    expect(section).not.toBeNull()
    expect(section.querySelectorAll('[data-source-line]')).toHaveLength(0)
  })
})

describe('pickSourceLineProps', () => {
  it('keeps only the source line attributes', () => {
    expect(pickSourceLineProps({ 'data-source-line': 2, id: 'x' })).toEqual({ 'data-source-line': 2 })
    expect(pickSourceLineProps({ id: 'x' })).toBeUndefined()
  })
})
