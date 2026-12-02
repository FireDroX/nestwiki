import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { MarkdownRenderer } from './MarkdownRenderer'

describe('MarkdownRenderer', () => {
  describe('restricted mode (default)', () => {
    it('strips an unknown custom tag', () => {
      const { container } = render(<MarkdownRenderer content="<mon-widget>hi</mon-widget>" />)
      expect(container.querySelector('mon-widget')).toBeNull()
      expect(container).toHaveTextContent('hi')
    })

    it('strips a style attribute', () => {
      const { container } = render(
        <MarkdownRenderer content='<div style="color:red">hi</div>' />,
      )
      expect(container.querySelector('[style]')).toBeNull()
      expect(container).toHaveTextContent('hi')
    })

    it('still renders the api-reference custom element', () => {
      const { container } = render(<MarkdownRenderer content="<api-reference></api-reference>" />)
      expect(container.querySelector('[data-slot="skeleton"]')).not.toBeNull()
    })
  })

  describe('pdf links', () => {
    const raw = 'https://wiki.example/api/media/123e4567-e89b-12d3-a456-426614174000/raw'

    it('renders a bare raw link with a .pdf text as a viewer', () => {
      const { container } = render(<MarkdownRenderer content={`[rapport.pdf](${raw})`} />)
      expect(container.querySelector('iframe')?.getAttribute('src')).toBe(`${raw}#toolbar=0&page=1`)
    })

    it('renders a bare raw link with another text as a link', () => {
      const { container } = render(<MarkdownRenderer content={`[le rapport](${raw})`} />)
      expect(container.querySelector('iframe')).toBeNull()
      expect(container.querySelector('a')).not.toBeNull()
    })

    it('renders a named raw link as a viewer whatever the text', () => {
      const { container } = render(<MarkdownRenderer content={`[le rapport](${raw}/rapport.pdf)`} />)
      expect(container.querySelector('iframe')).not.toBeNull()
    })
  })

  describe('full mode', () => {
    it('keeps an unknown custom tag', () => {
      const { container } = render(
        <MarkdownRenderer content="<mon-widget>hi</mon-widget>" mode="full" />,
      )
      expect(container.querySelector('mon-widget')).not.toBeNull()
    })

    it('strips script, iframe, object, embed, form, and base tags, including nested ones', () => {
      const content = [
        '<script>window.x = 1</script>',
        '',
        '<iframe src="//x"></iframe>',
        '',
        '<object data="//x"></object>',
        '',
        '<embed src="//x" />',
        '',
        '<form></form>',
        '',
        '<base href="//evil.example/" />',
        '',
        '<link rel="stylesheet" href="//evil.example/x.css" />',
        '',
        '<meta http-equiv="refresh" content="0;url=//evil.example" />',
        '',
        '<div><iframe src="//nested"></iframe></div>',
      ].join('\n')
      const { container } = render(<MarkdownRenderer content={content} mode="full" />)
      expect(container.querySelector('script')).toBeNull()
      expect(container.querySelector('iframe')).toBeNull()
      expect(container.querySelector('object')).toBeNull()
      expect(container.querySelector('embed')).toBeNull()
      expect(container.querySelector('form')).toBeNull()
      expect(container.querySelector('base')).toBeNull()
      expect(container.querySelector('link')).toBeNull()
      expect(container.querySelector('meta')).toBeNull()
    })

    it('neutralizes a javascript: href', () => {
      const { container } = render(
        <MarkdownRenderer content='<a href="javascript:alert(1)">click</a>' mode="full" />,
      )
      expect(container.querySelector('a')?.getAttribute('href')).toBeNull()
    })

    it('strips SVG animations that could set a javascript: link', () => {
      const content = [
        '<svg><a><set attributeName="href" to="javascript:alert(1)"/>',
        '<animate attributeName="href" values="javascript:alert(1)"/>',
        '<animateMotion dur="1s"/><animateTransform attributeName="transform"/><discard/>',
        '<text x="0" y="15">x</text></a></svg>',
      ].join('')
      const { container } = render(<MarkdownRenderer content={content} mode="full" />)

      expect(container.querySelector('svg text')).not.toBeNull()
      expect(container.querySelector('set, animate, animateMotion, animateTransform, discard')).toBeNull()
      expect(container.innerHTML).not.toContain('javascript:')
    })

    it('neutralizes a javascript: url in any attribute, including xlink:href', () => {
      const content =
        '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>\n\n<math href=" javascript:alert(1)"><mi>y</mi></math>'
      const { container } = render(<MarkdownRenderer content={content} mode="full" />)

      expect(container.querySelector('svg text')).not.toBeNull()
      expect(container.innerHTML).not.toContain('javascript:')
    })

    it('keeps the style attribute and custom data attributes untouched', () => {
      const { container } = render(
        <MarkdownRenderer content='<div style="color:red" data-x="1">hi</div>' mode="full" />,
      )
      const div = container.querySelector('div[data-x="1"]')
      expect(div).not.toBeNull()
      expect(div?.getAttribute('style')).toBe('color: red;')
    })

    it('scopes a <style> block to the rendered content root', () => {
      const { container } = render(
        <MarkdownRenderer content={'<style>p { color: red }</style>\n\nhello'} mode="full" />,
      )
      const style = container.querySelector('style')
      const rootId = container.firstElementChild?.getAttribute('id')
      expect(rootId).toBeTruthy()
      expect(style?.textContent).toContain(`@scope ([id="${rootId}"])`)
      expect(style?.textContent).toContain('p { color: red }')
    })

    it('strips @import rules from a <style> block', () => {
      const { container } = render(
        <MarkdownRenderer
          content={'<style>@import url(http://evil.example/x.css);\np { color: red }</style>'}
          mode="full"
        />,
      )
      expect(container.querySelector('style')?.textContent).not.toContain('@import')
    })

    it('strips a javascript: url() from a <style> block', () => {
      const { container } = render(
        <MarkdownRenderer
          content={'<style>p { background: url(javascript:alert(1)) }</style>'}
          mode="full"
        />,
      )
      expect(container.querySelector('style')?.textContent).not.toContain('javascript:')
    })

    it('does not crash on an empty style block', () => {
      const { container } = render(
        <MarkdownRenderer content={'<style></style>\n\nhello'} mode="full" />,
      )
      expect(container.querySelector('style')).not.toBeNull()
    })

    it('scopes multiple style blocks to the same root id', () => {
      const { container } = render(
        <MarkdownRenderer
          content={'<style>p { color: red }</style>\n\n<style>a { color: blue }</style>'}
          mode="full"
        />,
      )
      const styles = container.querySelectorAll('style')
      const rootId = container.firstElementChild?.getAttribute('id')
      expect(styles).toHaveLength(2)
      styles.forEach((style) => {
        expect(style.textContent).toContain(`[id="${rootId}"]`)
      })
    })

    it('drops the entire style block when braces are unbalanced (scope bypass exploit)', () => {
      const { container } = render(
        <MarkdownRenderer
          content={'<style>} body { background: red } p {</style>'}
          mode="full"
        />,
      )
      const style = container.querySelector('style')
      expect(style?.textContent).not.toContain('background: red')
    })

    it('drops a style block where an unterminated string hides an unbalanced brace', () => {
      const { container } = render(
        <MarkdownRenderer
          content={'<style>p { content: "\nbroken } body { background: red } p {" }</style>\n\nhello'}
          mode="full"
        />,
      )
      expect(container.querySelector('style')?.textContent).not.toContain('background: red')
    })
  })

  describe('LaTeX (full mode only)', () => {
    it('renders inline math with $$...$$', () => {
      const { container } = render(<MarkdownRenderer content="Euler: $$x^2$$" mode="full" />)
      expect(container.querySelector('.katex')).not.toBeNull()
    })

    it('renders block math with $$...$$ alone on its own paragraph', () => {
      const { container } = render(
        <MarkdownRenderer content={'$$\\int_0^1 f(x)dx$$'} mode="full" />,
      )
      expect(container.querySelector('.katex')).not.toBeNull()
    })

    it('does not render single-$ math (disabled via singleDollarTextMath: false)', () => {
      const { container } = render(<MarkdownRenderer content="Euler: $x^2$" mode="full" />)
      expect(container.querySelector('.katex')).toBeNull()
      expect(container).toHaveTextContent('Euler: $x^2$')
    })

    it('does not render math in restricted mode', () => {
      const { container } = render(<MarkdownRenderer content="Euler: $$x^2$$" />)
      expect(container.querySelector('.katex')).toBeNull()
      expect(container).toHaveTextContent('$$x^2$$')
    })

    it('does not treat two dollar signs in a price/shell-variable sentence as math', () => {
      const { container } = render(
        <MarkdownRenderer content="Ça coûte 5 $ ou 10 $ par mois." mode="full" />,
      )
      expect(container.querySelector('.katex')).toBeNull()
      expect(container).toHaveTextContent('Ça coûte 5 $ ou 10 $ par mois.')
    })

    it('does not render math inside a code block', () => {
      const { container } = render(
        <MarkdownRenderer content={'```\n$$x^2$$\n```'} mode="full" />,
      )
      expect(container.querySelector('.katex')).toBeNull()
    })
  })

  describe('preformatted text', () => {
    it('keeps a fenced code block without language inside a <pre>', () => {
      const { container } = render(<MarkdownRenderer content={'```\nline1\nline2\n```'} mode="full" />)
      expect(container.querySelector('pre > code')).toHaveTextContent('line1 line2')
    })

    it('keeps a raw HTML <pre> block', () => {
      const { container } = render(<MarkdownRenderer content={'<pre>a\nb</pre>'} mode="full" />)
      expect(container.querySelector('pre')?.textContent).toBe('a\nb')
    })

    it('does not wrap block math in a <pre>', () => {
      const { container } = render(<MarkdownRenderer content={'$$\nx^2\n$$'} mode="full" />)
      expect(container.querySelector('.katex')).not.toBeNull()
      expect(container.querySelector('pre')).toBeNull()
    })
  })

  describe('heading anchors', () => {
    it('gives each heading an id derived from its text, with a link to it', () => {
      const { container } = render(
        <MarkdownRenderer content={'# Guide de démarrage\n\n## Installation'} mode="full" />,
      )
      const heading = container.querySelector('h1')
      expect(heading?.id).toBe('guide-de-démarrage')
      expect(heading?.querySelector('a')?.getAttribute('href')).toBe('#guide-de-démarrage')
      expect(heading?.querySelector('a')).toHaveAccessibleName('Lien vers cette section')
      expect(container.querySelector('h2')?.id).toBe('installation')
    })

    it('suffixes duplicate headings', () => {
      const { container } = render(
        <MarkdownRenderer content={'## Exemple\n\n## Exemple'} mode="full" />,
      )
      const ids = Array.from(container.querySelectorAll('h2')).map((heading) => heading.id)
      expect(ids).toEqual(['exemple', 'exemple-1'])
    })

    it('keeps an id written by hand in raw HTML', () => {
      const { container } = render(
        <MarkdownRenderer content={'<h2 id="perso">Titre</h2>\n\n## Perso'} mode="full" />,
      )
      const ids = Array.from(container.querySelectorAll('h2')).map((heading) => heading.id)
      expect(ids).toEqual(['perso', 'perso-1'])
    })

    it('does not add ids or anchor links in restricted mode', () => {
      const { container } = render(<MarkdownRenderer content="## Installation" />)
      expect(container.querySelector('h2')?.id).toBe('')
      expect(container.querySelector('h2 a')).toBeNull()
    })
  })

  describe('callouts', () => {
    it.each([
      ['NOTE', 'note', 'Remarque'],
      ['TIP', 'tip', 'Astuce'],
      ['IMPORTANT', 'important', 'Important'],
      ['WARNING', 'warning', 'Attention'],
      ['CAUTION', 'caution', 'Danger'],
    ])('renders a [!%s] blockquote as a %s callout', (marker, type, title) => {
      const { container } = render(
        <MarkdownRenderer content={`> [!${marker}]\n> Contenu`} mode="full" />,
      )
      const callout = container.querySelector(`[data-callout="${type}"]`)
      expect(callout).not.toBeNull()
      expect(callout).toHaveTextContent(title)
      expect(callout).toHaveTextContent('Contenu')
      expect(callout).not.toHaveTextContent('[!')
      expect(container.querySelector('blockquote')).toBeNull()
    })

    it('accepts a lowercase marker', () => {
      const { container } = render(<MarkdownRenderer content={'> [!tip]\n> Contenu'} mode="full" />)
      expect(container.querySelector('[data-callout="tip"]')).not.toBeNull()
    })

    it('uses the text after the marker as a custom title', () => {
      const { container } = render(
        <MarkdownRenderer content={'> [!WARNING] Migration requise\n> Lancez les migrations.'} mode="full" />,
      )
      const callout = container.querySelector('[data-callout="warning"]')
      expect(callout).toHaveTextContent('Migration requise')
      expect(callout).not.toHaveTextContent('Attention')
      expect(callout).toHaveTextContent('Lancez les migrations.')
    })

    it('keeps every paragraph of a multi-paragraph callout', () => {
      const { container } = render(
        <MarkdownRenderer content={'> [!NOTE]\n>\n> Premier\n>\n> Second'} mode="full" />,
      )
      const paragraphs = container.querySelectorAll('[data-callout="note"] > p')
      expect(paragraphs).toHaveLength(3)
      expect(paragraphs[1]).toHaveTextContent('Premier')
      expect(paragraphs[2]).toHaveTextContent('Second')
    })

    it('leaves a blockquote with an unknown marker untouched', () => {
      const { container } = render(<MarkdownRenderer content={'> [!FOO]\n> Contenu'} mode="full" />)
      expect(container.querySelector('[data-callout]')).toBeNull()
      expect(container.querySelector('blockquote')).toHaveTextContent('[!FOO]')
    })

    it('leaves a regular blockquote untouched', () => {
      const { container } = render(<MarkdownRenderer content="> Une citation" mode="full" />)
      expect(container.querySelector('blockquote')).toHaveTextContent('Une citation')
    })

    it('renders callouts in restricted mode too', () => {
      const { container } = render(<MarkdownRenderer content={'> [!CAUTION]\n> Contenu'} />)
      expect(container.querySelector('[data-callout="caution"]')).toHaveTextContent('Danger')
    })

    it('does not let restricted mode forge a callout with raw HTML', () => {
      const { container } = render(
        <MarkdownRenderer content='<wiki-callout data-callout-type="note">x</wiki-callout>' />,
      )
      expect(container.querySelector('[data-callout]')).toBeNull()
    })
  })

  describe('anchor prefix', () => {
    it('prefixes heading ids and in-page links so several pages can share one document', () => {
      const { container } = render(
        <MarkdownRenderer content={'# Setup\n\n[go](#setup) [out](/pages/faq#setup)'} mode="full" anchorPrefix="page-1-" />,
      )
      expect(container.querySelector('h1')?.id).toBe('page-1-setup')
      const linkTo = (text: string) =>
        [...container.querySelectorAll('a')].find((link) => link.textContent === text)?.getAttribute('href')
      expect(linkTo('go')).toBe('#page-1-setup')
      expect(linkTo('out')).toBe('/pages/faq#setup')
    })

    it('leaves ids written by the author untouched so their CSS keeps applying', () => {
      const { container } = render(
        <MarkdownRenderer
          content={'<div id="box">x</div>\n\n[to box](#box)'}
          mode="full"
          anchorPrefix="page-1-"
        />,
      )
      expect(container.querySelector('#box')).not.toBeNull()
      const link = [...container.querySelectorAll('a')].find((candidate) => candidate.textContent === 'to box')
      expect(link?.getAttribute('href')).toBe('#box')
    })

    it('prefixes footnote ids and their references together', () => {
      const { container } = render(
        <MarkdownRenderer content={'Text[^1]\n\n[^1]: Note'} mode="full" anchorPrefix="page-1-" />,
      )
      const reference = container.querySelector('a[data-footnote-ref]')
      const target = reference?.getAttribute('href')?.slice(1) ?? ''
      expect(target.startsWith('page-1-')).toBe(true)
      expect(container.querySelector(`[id="${target}"]`)).not.toBeNull()
    })

    it('keeps plain ids without a prefix', () => {
      const { container } = render(<MarkdownRenderer content="# Setup" mode="full" />)
      expect(container.querySelector('h1')?.id).toBe('setup')
    })
  })
  describe('broken internal links', () => {
    const content = '[Guide](/pages/docs/guide#setup) [FAQ](/pages/faq) [Out](https://example.org)'

    function linkNamed(container: HTMLElement, name: string) {
      return [...container.querySelectorAll('a')].find((link) => link.textContent === name)
    }

    it('marks a link to a missing page as broken in full mode, and keeps it clickable', () => {
      const { container } = render(
        <MarkdownRenderer content={content} mode="full" brokenLinks={['/docs/guide']} />,
      )
      const broken = linkNamed(container, 'Guide')
      expect(broken).toHaveAttribute('data-broken-link')
      expect(broken).toHaveAttribute('title', 'Page introuvable')
      expect(broken).toHaveAttribute('href', '/pages/docs/guide#setup')
      expect(linkNamed(container, 'FAQ')).not.toHaveAttribute('data-broken-link')
      expect(linkNamed(container, 'Out')).not.toHaveAttribute('data-broken-link')
    })

    it('does not mark links in restricted mode', () => {
      const { container } = render(<MarkdownRenderer content={content} brokenLinks={['/docs/guide']} />)
      expect(linkNamed(container, 'Guide')).not.toHaveAttribute('data-broken-link')
    })
  })

  describe('source line markers', () => {
    const content = [
      '# Title',
      '',
      'Paragraph',
      '',
      '- one',
      '- two',
      '',
      '```ts',
      'const a = 1',
      '```',
      '',
      '| a | b |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '```mermaid',
      'flowchart LR',
      '  A --> B',
      '```',
      '',
      '> [!NOTE]',
      '> hello',
    ].join('\n')

    function startLines(container: HTMLElement, selector: string): string[] {
      return Array.from(container.querySelectorAll(selector)).map((el) => el.getAttribute('data-source-line') ?? '')
    }

    it('adds no marker by default', () => {
      const { container } = render(<MarkdownRenderer content={content} mode="full" />)
      expect(container.querySelector('[data-source-line]')).toBeNull()
    })

    it('adds no marker in restricted mode', () => {
      const { container } = render(<MarkdownRenderer content={content} sourceLineMarkers />)
      expect(container.querySelector('[data-source-line]')).toBeNull()
    })

    it('marks blocks with their source lines in full mode', () => {
      const { container } = render(<MarkdownRenderer content={content} mode="full" sourceLineMarkers />)
      expect(startLines(container, 'h1')).toEqual(['1'])
      expect(startLines(container, 'body > div > p, div > p:not([class])')).toContain('3')
      expect(startLines(container, 'li')).toEqual(['5', '6'])
      expect(startLines(container, 'tbody tr')).toEqual(['14'])
      expect(container.querySelector('[data-callout]')?.getAttribute('data-source-line')).toBe('21')
      expect(container.querySelector('[data-source-line="16"]')?.getAttribute('data-source-line-end')).toBe('19')
    })
  })
})
