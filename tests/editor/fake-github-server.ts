import { readContent } from '../../scripts/lib/content-files.ts'
import { fakeGithub } from '../../functions/test/fake-github.ts'

const content = readContent('tests/fixtures/content')
if (content.kind !== 'read') throw new Error('fixture content has links')
await fakeGithub(content.files).serve(Number(process.env.FAKE_GITHUB_PORT))
