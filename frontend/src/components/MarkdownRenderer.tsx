import { type ComponentProps, createContext, memo, type ReactNode, useContext, useId, useMemo } from 'react'
import type { Element } from 'hast'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { useTranslation } from 'react-i18next'
import 'katex/dist/katex.min.css'
import { ApiReferenceViewer } from '#components/ApiReferenceViewer'
import { CodeBlock } from '#components/CodeBlock'
import { MarkdownCallout } from '#components/MarkdownCallout'
import { MarkdownHeading } from '#components/MarkdownHeading'
import { MermaidDiagram } from '#components/MermaidDiagram'
import { PdfPreview } from '#components/PdfPreview'
import { CALLOUT_TAG_NAME, rehypeCallouts } from '#lib/markdown-callouts'
import { rehypeHeadingIds, rehypePrefixAnchors } from '#lib/markdown-headings'
import { MERMAID_TAG_NAME, rehypeMermaid } from '#lib/markdown-mermaid'
import { isPdfLink } from '#lib/markdown-pdf'
import { rehypeHardenFullMode } from '#lib/markdown-sanitize'
import { rehypeScopeStyles } from '#lib/markdown-css-scope'
import { pickSourceLineProps, rehypeSourceLines } from '#lib/markdown-source-lines'
import { cn } from '#lib/utils'
import { toLinkedPagePath } from '#utils/page-link'

function lastPathSegment(href: string): string {
  const segment = href.split(/[?#]/)[0].split('/').pop() ?? ''
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

function toPlainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(toPlainText).join('')
  }
  return ''
}

function isHighlightedCodeBlock(pre: Element | undefined): boolean {
  const [code] = pre?.children ?? []
  if (code?.type !== 'element' || code.tagName !== 'code') {
    return false
  }
  const classNames = code.properties?.className
  return Array.isArray(classNames) && classNames.some((name) => String(name).startsWith('language-'))
}

const MARKDOWN_SANITIZE_SCHEMA = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'api-reference'],
}

interface MarkdownRendererProps {
  content: string
  mode?: 'full' | 'restricted'
  anchorPrefix?: string
  brokenLinks?: string[]
  sourceLineMarkers?: boolean
}

const NO_BROKEN_LINKS: ReadonlySet<string> = new Set()
const BrokenLinksContext = createContext(NO_BROKEN_LINKS)

function MarkdownLink({ href, children, className, node: _node, ...rest }: ComponentProps<'a'> & { node?: unknown }) {
  const { t } = useTranslation()
  const brokenLinks = useContext(BrokenLinksContext)
  const text = toPlainText(children)
  if (href && isPdfLink(href, text)) {
    const filename = text || lastPathSegment(href) || href
    return <PdfPreview url={href} filename={filename} interactive className="my-2 h-[28rem] max-w-2xl" />
  }
  const linkedPath = href && brokenLinks.size > 0 ? toLinkedPagePath(href, window.location.origin) : null
  if (linkedPath && brokenLinks.has(linkedPath)) {
    return (
      <a
        href={href}
        {...rest}
        data-broken-link=""
        title={t('markdown.brokenLink')}
        className={cn('decoration-destructive decoration-dotted', className)}
      >
        {children}
      </a>
    )
  }
  return (
    <a href={href} className={className} {...rest}>
      {children}
    </a>
  )
}

const MARKDOWN_BODY_CLASSES = cn(
  'max-w-none space-y-4 text-sm leading-relaxed break-words',
  '[&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:mt-6',
  '[&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-6',
  '[&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-4',
  '[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2',
  '[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6',
  '[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground',
  '[&_hr]:border-border',
  '[&_img]:max-w-full [&_img]:rounded-md',
  '[&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:p-2 [&_td]:border [&_td]:border-border [&_td]:p-2',
  '[&_details]:mt-2 [&_details]:rounded-md [&_details]:border [&_details]:border-border [&_details]:p-3',
  '[&_summary]:cursor-pointer [&_summary]:select-none [&_summary]:font-medium',
  '[&_details[open]_summary]:mb-3',
)

const markdownComponents = {
  pre({ children, node, className, ...rest }: ComponentProps<'pre'> & { node?: Element }) {
    if (isHighlightedCodeBlock(node)) {
      const sourceLineProps = pickSourceLineProps(rest)
      return sourceLineProps ? <div {...sourceLineProps}>{children}</div> : <>{children}</>
    }
    return (
      <pre
        className={cn('overflow-x-auto rounded-md bg-muted p-4 text-sm [&>code]:bg-transparent [&>code]:p-0', className)}
        {...rest}
      >
        {children}
      </pre>
    )
  },
  'api-reference': () => <ApiReferenceViewer />,
  [CALLOUT_TAG_NAME]: MarkdownCallout,
  [MERMAID_TAG_NAME]: MermaidDiagram,
  h1: (props: ComponentProps<'h1'>) => <MarkdownHeading level={1} {...props} />,
  h2: (props: ComponentProps<'h2'>) => <MarkdownHeading level={2} {...props} />,
  h3: (props: ComponentProps<'h3'>) => <MarkdownHeading level={3} {...props} />,
  h4: (props: ComponentProps<'h4'>) => <MarkdownHeading level={4} {...props} />,
  h5: (props: ComponentProps<'h5'>) => <MarkdownHeading level={5} {...props} />,
  h6: (props: ComponentProps<'h6'>) => <MarkdownHeading level={6} {...props} />,
  a: MarkdownLink,
  code({ className, children, node: _node, ...rest }: ComponentProps<'code'> & { node?: unknown }) {
    const match = /language-(\S+)/.exec(className ?? '')
    if (match) {
      return <CodeBlock language={match[1].toLowerCase()} code={String(children).replace(/\n$/, '')} />
    }
    return (
      <code className={cn('rounded bg-muted px-1 py-0.5 text-sm [overflow-wrap:anywhere]', className)} {...rest}>
        {children}
      </code>
    )
  },
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
  mode = 'restricted',
  anchorPrefix,
  brokenLinks,
  sourceLineMarkers = false,
}: MarkdownRendererProps) {
  const scopeId = useId()
  const brokenLinkSet = useMemo(
    () => (mode === 'full' && brokenLinks?.length ? new Set(brokenLinks) : NO_BROKEN_LINKS),
    [mode, brokenLinks],
  )
  const remarkPlugins: Array<unknown> =
    mode === 'full' ? [remarkGfm, [remarkMath, { singleDollarTextMath: false }]] : [remarkGfm]
  const rehypePlugins: Array<unknown> =
    mode === 'full'
      ? [rehypeRaw, rehypeHardenFullMode, rehypeMermaid, [rehypeScopeStyles, scopeId], rehypeHeadingIds, rehypeKatex, rehypeCallouts]
      : [rehypeRaw, [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA], rehypeCallouts]
  if (anchorPrefix) {
    rehypePlugins.push([rehypePrefixAnchors, anchorPrefix])
  }
  if (sourceLineMarkers && mode === 'full') {
    rehypePlugins.push(rehypeSourceLines)
  }

  return (
    <div id={mode === 'full' ? scopeId : undefined} className={MARKDOWN_BODY_CLASSES}>
      <BrokenLinksContext.Provider value={brokenLinkSet}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins as Parameters<typeof ReactMarkdown>[0]['remarkPlugins']}
          rehypePlugins={rehypePlugins as Parameters<typeof ReactMarkdown>[0]['rehypePlugins']}
          components={markdownComponents}
        >
          {content}
        </ReactMarkdown>
      </BrokenLinksContext.Provider>
    </div>
  )
})
