import { existsSync, rmSync, writeFileSync } from 'node:fs'

const SECRETS = 'functions/.secret.local'

export default function writeSecrets() {
  if (existsSync(SECRETS)) return undefined
  writeFileSync(SECRETS, 'GITHUB_TOKEN=fake-emulator-token\n')
  return () => {
    rmSync(SECRETS)
  }
}
