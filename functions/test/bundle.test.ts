import { rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { describe, expect, it, vi } from 'vitest'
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

  it('runs every function as functions-runtime, named in full once deploy resolves the project', async () => {
    const params = createRequire(import.meta.url)(
      'firebase-tools/lib/deploy/functions/params.js',
    ) as {
      ParamValue: new (value: string, internal: boolean, types: Record<string, boolean>) => unknown
      resolveString: (from: string, values: Record<string, unknown>) => string
    }
    const project = { PROJECT_ID: new params.ParamValue('demo-project', true, { string: true }) }
    const outfile = `${root}lib/endpoints.test.js`
    await build({ ...options, outfile })
    vi.stubEnv('FIREBASE_CONFIG', JSON.stringify({ storageBucket: 'demo-bucket' }))
    try {
      const functions = (await import(outfile)) as Record<
        string,
        { __endpoint: { serviceAccountEmail?: string | { toCEL(): string } } }
      >
      const accounts = Object.entries(functions).map(([name, fn]) => {
        const account = fn.__endpoint.serviceAccountEmail
        const wire = typeof account === 'object' ? account.toCEL() : String(account)
        return [name, params.resolveString(wire, project)]
      })
      expect(accounts.length).toBeGreaterThan(0)
      for (const [name, account] of accounts) {
        expect(account, name).toBe('functions-runtime@demo-project.iam.gserviceaccount.com')
      }
    } finally {
      vi.unstubAllEnvs()
      rmSync(outfile)
    }
  })
})
