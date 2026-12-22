import type { Item, Merged } from './merge.ts'
import type { Matches, Pages, Shrunk } from './schema.ts'
import type { Sources } from './sources.ts'

const escape = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char,
  )

const PATHS: Record<Item['kind'], (slug: string) => string> = {
  project: (slug) => `/projects/${slug}`,
  news: (slug) => `/news/${slug}`,
  award: () => '/awards',
}

function row(item: Item, site: string): string {
  const path = PATHS[item.kind](item.slug)
  const link = (prefix: string, label: string) =>
    site ? `<a href="${escape(site + prefix + path)}">${label}</a>` : label
  return `<tr>
<td>${escape(item.title.en)}<br><span class="cn">${escape(item.title.cn)}</span></td>
<td>${link('', 'EN')} · ${link('/cn', '中文')}</td>
<td>${item.source.join(', ') || '—'}</td>
<td>${item.machineTranslated.map(escape).join('<br>') || '—'}</td>
<td>${item.notes.map(escape).join('<br>') || ''}</td>
</tr>`
}

function table(title: string, items: Item[], site: string): string {
  return `<h2>${title} (${String(items.length)})</h2>
<table><thead><tr><th>Item</th><th>Preview</th><th>Source</th><th>Machine-translated</th><th>To check</th></tr></thead>
<tbody>${items.map((item) => row(item, site)).join('\n')}</tbody></table>`
}

export function report(
  merged: Merged,
  sources: Sources,
  matches: Matches,
  pages: Pages,
  site: string,
  shrunk: [string, Shrunk][],
): string {
  const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
  const usedBy = (id: string) =>
    Object.entries(merged.files)
      .filter(([, text]) => text.includes(`"${id}"`))
      .map(([file]) => file.replace(/\.json$/, ''))
      .join(', ')
  const of = (kind: Item['kind']) => merged.items.filter((item) => item.kind === kind)
  const both = merged.items.filter(
    (item) => item.source.includes('en-site') && item.source.includes('cn-site'),
  )
  const translated = merged.items.reduce((sum, item) => sum + item.machineTranslated.length, 0)
  const categories = matches.projects.reduce<Record<string, string[]>>((all, project) => {
    ;(all[project.category] ??= []).push(project.title.en ?? project.slug)
    return all
  }, {})
  const counts: [string, string][] = [
    [
      'English site (V1)',
      `${String(sources.v1.projects.length)} projects, ${String(sources.v1.projects.reduce((n, p) => n + p.images.length, 0))} images, ${String(sources.v1.news.length)} news, ${String(sources.v1.awards.length)} award entries`,
    ],
    [
      'Chinese site',
      `${String(sources.cn.projects.length)} projects, ${String(sources.cn.news.length)} news, ${String(sources.cn.honors.length)} honour pages`,
    ],
    [
      'Migrated',
      `${String(of('project').length)} projects, ${String(of('news').length)} news, ${String(of('award').length)} awards, ${String(merged.photos.length)} photos`,
    ],
    ['Merged from both sites', String(both.length)],
    ['Machine-translated fields', String(translated)],
    ['Photos under 1600 px wide', String(new Set(merged.lowResolution.map((low) => low.url)).size)],
    ['Left out', String(matches.excluded.length)],
    ['Photos that could not be downloaded', String(sources.failures.length)],
  ]
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>ATL migration report</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:2rem;color:#111;max-width:1400px}
table{border-collapse:collapse;width:100%;margin-bottom:2rem}
td,th{border-bottom:1px solid #ddd;padding:.4rem .6rem;text-align:left;vertical-align:top}
th{background:#f4f4f4;position:sticky;top:0}
.cn{color:#555}
</style></head><body>
<h1>ATL V2 content migration report</h1>
<p>Machine-translated fields need a human check, as do the place and project names. Preview links open the item on the preview site once it is built.</p>
<table>${counts.map(([label, value]) => `<tr><th>${label}</th><td>${value}</td></tr>`).join('')}</table>
<h2>Proposed categories</h2>
<table>${Object.entries(categories)
    .map(
      ([id, names]) =>
        `<tr><th>${id} (${String(names.length)})</th><td>${names.map(escape).join(', ')}</td></tr>`,
    )
    .join('')}</table>
${table('Projects', of('project'), site)}
${table('News', of('news'), site)}
${table('Awards', of('award'), site)}
<h2>Left out (${String(matches.excluded.length)})</h2>
<table><thead><tr><th>Kind</th><th>Source</th><th>Reason</th></tr></thead><tbody>
${matches.excluded.map((item) => `<tr><td>${item.kind}</td><td>${escape(item.ref)}</td><td>${escape(item.reason)}</td></tr>`).join('\n')}
</tbody></table>
<h2>Old addresses and where they now go (${String(merged.redirects.length)})</h2>
<p>Also in <code>scripts/migrate/redirects.json</code>, for ticket 11.</p>
<table><thead><tr><th>Old address</th><th>New address</th></tr></thead><tbody>
${merged.redirects.map((r) => `<tr><td>${escape(r.from)}</td><td>${escape(r.to)}</td></tr>`).join('\n')}
</tbody></table>
<h2>Page text</h2>
<p>Machine-translated or written from the other language:</p>
<ul>${pages.translated.map((line) => `<li>${escape(line)}</li>`).join('')}</ul>
<p>To confirm:</p>
<ul>${pages.check.map((line) => `<li>${escape(line)}</li>`).join('')}</ul>
<h2>Low-resolution photos (best copy under 1600 px wide)</h2>
<table><thead><tr><th>Used by</th><th>Width</th><th>Best copy</th></tr></thead><tbody>
${merged.lowResolution.map((low) => `<tr><td>${escape(low.item)}</td><td>${String(low.width)}</td><td>${escape(low.url)}</td></tr>`).join('\n')}
</tbody></table>
<h2>Originals re-encoded to fit the editor's upload limit (${String(shrunk.length)})</h2>
<p>Saved as high-quality JPEGs under the limit, so they can still be cropped in the editor. Width and height are unchanged.</p>
<table><thead><tr><th>Photo</th><th>Used by</th><th>Before</th><th>After</th><th>JPEG quality</th></tr></thead><tbody>
${shrunk.map(([id, s]) => `<tr><td>${id}</td><td>${escape(usedBy(id))}</td><td>${megabytes(s.from)}</td><td>${megabytes(s.to)}</td><td>${String(s.quality)}</td></tr>`).join('\n')}
</tbody></table>
<h2>Photos that could not be downloaded (${String(sources.failures.length)})</h2>
<p>Gone: the server answered 404. Failed: no answer after three tries; running the fetch again may get it.</p>
<table><thead><tr><th>Address</th><th>Result</th><th>Reason</th></tr></thead><tbody>
${sources.failures.map((f) => `<tr><td>${escape(f.url)}</td><td>${f.kind}</td><td>${escape(f.reason)}</td></tr>`).join('\n')}
</tbody></table>
</body></html>
`
}
