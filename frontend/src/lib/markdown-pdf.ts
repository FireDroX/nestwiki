const MEDIA_RAW_PATH = /\/api\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/raw(?:\/[^/]+)?\/?$/i

function endsWithPdf(value: string): boolean {
  return value.toLowerCase().endsWith('.pdf')
}

function pathnameOf(href: string): string {
  const withoutQuery = href.split(/[?#]/)[0]
  try {
    return new URL(withoutQuery, 'http://localhost').pathname
  } catch {
    return withoutQuery
  }
}

export function isPdfLink(href: string, text: string): boolean {
  const pathname = pathnameOf(href)
  if (endsWithPdf(pathname)) {
    return true
  }
  return MEDIA_RAW_PATH.test(pathname) && endsWithPdf(text.trim())
}
