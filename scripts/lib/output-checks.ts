import { MAX_DERIVED_BYTES } from '../../shared/schema/photos.ts'

const BLOCKED_DOMAINS = [
  'googleapis.com',
  'gstatic.com',
  'google-analytics.com',
  'googletagmanager.com',
  'google.com/recaptcha',
  'recaptcha.net',
  'google.com/maps/embed',
  'firebaseio.com',
]

export interface OutputFile {
  path: string
  size: number
  text?: string
}

const IMAGE = /\.(avif|gif|jpe?g|png|svg|webp)$/i

export function findBlockedDomains(files: OutputFile[], editorFiles: ReadonlySet<string>) {
  return files
    .filter((file) => !isEditorFile(file.path, editorFiles))
    .flatMap((file) => [
      ...BLOCKED_DOMAINS.filter((domain) => file.text?.includes(domain)).map(
        (domain) => `${file.path} mentions ${domain}`,
      ),
      ...findGoogleResources(file).map((address) => `${file.path} loads ${address}`),
    ])
}

const GOOGLE = /^(https?:)?\/\/([a-z0-9-]+\.)*google\.[a-z.]+\//i

function findGoogleResources({ path, text }: OutputFile) {
  if (!path.endsWith('.html') || !text) return []
  return findLinks(path, text.replace(/<(a|area)\b[^>]*>/gi, '')).filter((link) =>
    GOOGLE.test(link),
  )
}

function isEditorFile(path: string, editorFiles: ReadonlySet<string>) {
  return path === 'admin/index.html' || path.startsWith('admin/') || editorFiles.has(path)
}

const EDITOR_FIELD = /"(machineTranslated|source)"\s*:/

export function findEditorFields(files: OutputFile[], editorFiles: ReadonlySet<string>) {
  return files
    .filter((file) => /\.(html|json)$/.test(file.path) && !isEditorFile(file.path, editorFiles))
    .flatMap((file) => {
      const field = EDITOR_FIELD.exec(file.text ?? '')?.[1]
      return field ? [`${file.path} contains the editor-only field ${field}`] : []
    })
}

export function findOversizedImages(files: OutputFile[]) {
  return files
    .filter((file) => IMAGE.test(file.path) && file.size > MAX_DERIVED_BYTES)
    .map((file) => `${file.path} is ${Math.round(file.size / 1024)} KB`)
}

function findLinks(path: string, text: string): string[] {
  if (path.endsWith('.css')) {
    return [...text.matchAll(/url\(\s*['"]?([^'")]+)/g)].map((match) => match[1])
  }
  const markup = text.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1')
  const tags = markup.matchAll(
    /<(?:a|area|link|img|script|source|video|audio|iframe|embed|object)\b[^>]*>/gi,
  )
  return [...tags].flatMap(([tag]) =>
    [...tag.matchAll(/\s(href|src|srcset|poster|data)="([^"]*)"/g)].flatMap(([, name, value]) =>
      name === 'srcset' ? value.split(',').map((part) => part.trim().split(/\s+/)[0]) : [value],
    ),
  )
}

export function findBrokenLinks(files: OutputFile[]) {
  const paths = new Set(files.map((file) => file.path))
  const exists = (path: string) => {
    const bare = path.replace(/\/$/, '')
    return bare === ''
      ? paths.has('index.html')
      : [bare, `${bare}/index.html`, `${bare}.html`].some((candidate) => paths.has(candidate))
  }

  return files
    .filter(
      (file): file is Required<OutputFile> =>
        /\.(html|css)$/.test(file.path) && file.text !== undefined,
    )
    .flatMap((file) =>
      findLinks(file.path, file.text)
        .filter(
          (link) => link && !link.startsWith('#') && !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(link),
        )
        .filter((link) => {
          const url = new URL(link, `http://site.local/${file.path}`)
          return !exists(decodeURIComponent(url.pathname).slice(1))
        })
        .map((link) => `${file.path} links to missing ${link}`),
    )
}
