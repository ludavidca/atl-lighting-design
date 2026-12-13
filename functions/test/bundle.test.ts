import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { describe, expect, it } from 'vitest'
import { options, root } from '../build-options.ts'

describe('functions build', () => {
  it('puts shared/schema inside the deployed file', async () => {
    const result = await build({
      ...options,
      entryPoints: undefined,
      outfile: undefined,
      stdin: {
        contents: "export { LOCALES } from '../../shared/schema/locales'",
        resolveDir: `${root}src`,
        loader: 'ts',
      },
      write: false,
    })
    const code = result.outputFiles![0]!.text
    expect(code).not.toMatch(/from\s+["']\./)

    const bundled = await import(`data:text/javascript,${encodeURIComponent(code)}`)
    expect(bundled.LOCALES).toEqual(['en', 'cn'])
  })

  it('lists every package the content validator needs in the functions dependencies', async () => {
    const result = await build({
      ...options,
      entryPoints: undefined,
      outfile: undefined,
      stdin: {
        contents: "export { validateContent } from '../../shared/schema/validate.ts'",
        resolveDir: `${root}src`,
        loader: 'ts',
      },
      write: false,
      metafile: true,
    })
    const external = Object.values(result.metafile.outputs).flatMap(({ imports }) =>
      imports.filter(({ external }) => external).map(({ path }) => path),
    )
    const manifest = JSON.parse(readFileSync(`${root}package.json`, 'utf8')) as {
      dependencies: Record<string, string>
    }
    expect(external).toContain('zod')
    for (const name of external) expect(Object.keys(manifest.dependencies)).toContain(name)
  })
})
