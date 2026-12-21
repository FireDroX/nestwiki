import { afterEach, describe, expect, it } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { MarkdownRenderer } from './MarkdownRenderer'

const diagram = (code: string) => '```mermaid\n' + code + '\n```'

const globals = window as unknown as Record<string, unknown>

describe('Mermaid diagrams security with the real renderer', () => {
  afterEach(() => {
    delete globals.__clickExecuted
    delete globals.__scriptExecuted
  })

  it('does not turn a javascript: click directive into an active link or callback', async () => {
    const code = [
      'flowchart TD',
      '  A[Start] --> B[End]',
      '  click A "javascript:window.__clickExecuted=1" "tip"',
      '  click B call window.__clickExecuted()',
    ].join('\n')
    const { container } = render(<MarkdownRenderer content={diagram(code)} mode="full" />)
    await waitFor(() => expect(container.querySelector('[data-slot="mermaid-diagram"] svg')).not.toBeNull(), {
      timeout: 10000,
    })
    const rendered = container.querySelector('[data-slot="mermaid-diagram"]') as HTMLElement
    expect(rendered.innerHTML).not.toMatch(/javascript:/i)
    expect(rendered.querySelectorAll('[onclick]')).toHaveLength(0)
    rendered.querySelectorAll('a').forEach((anchor) => {
      Array.from(anchor.attributes).forEach((attribute) => expect(attribute.value).not.toMatch(/^\s*javascript:/i))
    })
    rendered.querySelectorAll('.node').forEach((node) => node.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(globals.__clickExecuted).toBeUndefined()
  })

  it('turns a click href directive with a safe URL into an active link', async () => {
    const code = [
      'flowchart LR',
      '  A[Site] --> B[Page] --> C[Mail] --> D[New tab]',
      '  click A href "https://example.com/docs"',
      '  click B href "/pages/documentation"',
      '  click C href "mailto:team@example.com"',
      '  click D href "https://example.org/" _blank',
    ].join('\n')
    const { container } = render(<MarkdownRenderer content={diagram(code)} mode="full" />)
    await waitFor(() => expect(container.querySelector('[data-slot="mermaid-diagram"] svg')).not.toBeNull(), {
      timeout: 10000,
    })
    const anchors = Array.from(container.querySelectorAll('[data-slot="mermaid-diagram"] svg a'))
    const links = anchors.map((anchor) => ({
      href: anchor.getAttribute('href') ?? anchor.getAttribute('xlink:href'),
      target: anchor.getAttribute('target'),
      text: anchor.textContent,
    }))
    expect(links).toEqual([
      { href: 'https://example.com/docs', target: null, text: 'Site' },
      { href: '/pages/documentation', target: null, text: 'Page' },
      { href: 'mailto:team@example.com', target: null, text: 'Mail' },
      { href: 'https://example.org/', target: '_blank', text: 'New tab' },
    ])
  })

  it('does not turn a data:, vbscript: or file: URL into a link', async () => {
    const code = [
      'flowchart LR',
      '  A[Data] --> B[Vbscript] --> C[File]',
      '  click A href "data:text/html,<b>x</b>"',
      '  click B href "vbscript:msgbox(1)"',
      '  click C href "file:///etc/passwd"',
    ].join('\n')
    const { container } = render(<MarkdownRenderer content={diagram(code)} mode="full" />)
    await waitFor(() => expect(container.querySelector('[data-slot="mermaid-diagram"] svg')).not.toBeNull(), {
      timeout: 10000,
    })
    const rendered = container.querySelector('[data-slot="mermaid-diagram"]') as HTMLElement
    expect(rendered.querySelectorAll('a')).toHaveLength(0)
    expect(rendered.innerHTML).not.toMatch(/data:text|vbscript:|file:/i)
  })

  it('does not render a script tag or an event handler written in a label', async () => {
    const code = 'flowchart TD\n  X["<script>window.__scriptExecuted=1</script><img src=x onerror=window.__scriptExecuted=1>"] --> Y'
    const { container } = render(<MarkdownRenderer content={diagram(code)} mode="full" />)
    await waitFor(() => expect(container.querySelector('[data-slot="mermaid-diagram"] svg')).not.toBeNull(), {
      timeout: 10000,
    })
    const rendered = container.querySelector('[data-slot="mermaid-diagram"]') as HTMLElement
    expect(rendered.querySelectorAll('script, img, [onerror], [onclick]')).toHaveLength(0)
    expect(globals.__scriptExecuted).toBeUndefined()
  })
})
