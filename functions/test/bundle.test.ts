import { build } from 'esbuild'
import { describe, expect, it } from 'vitest'
import type { validateContent } from '../../shared/schema/validate.ts'
import { options, root } from '../build-options.ts'

describe('functions build', () => {
  it('bundles shared/schema and zod so the validator runs from the deployed file', async () => {
    const result = await build({
      ...options,
      entryPoints: undefined,
      outfile: undefined,
      stdin: {
        contents: [
          "export { LOCALES } from '../../shared/schema/locales'",
          "export { validateContent } from '../../shared/schema/validate.ts'",
        ].join('\n'),
        resolveDir: `${root}src`,
        loader: 'ts',
      },
      write: false,
    })
    const code = result.outputFiles[0].text
    expect(code).not.toMatch(/from\s+["'][^"']/)

    const bundled = (await import(`data:text/javascript,${encodeURIComponent(code)}`)) as {
      LOCALES: unknown
      validateContent: typeof validateContent
    }
    expect(bundled.LOCALES).toEqual(['en', 'cn'])
    const report = bundled.validateContent({}, { photos: 'skip' })
    expect(report.errors[0].message.cn).toBe('缺少此文件')
  })
})
