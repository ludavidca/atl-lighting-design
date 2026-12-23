import type { Text } from '../../../../shared/schema/content'
import type { MessageKey } from '../../../../shared/schema/messages'
import { uploadProblem } from '../../../../shared/schema/photos'

type Stage = 'uploading' | 'processing' | 'failed' | 'interrupted'

export interface Job {
  key: string
  project: string
  name: string
  id?: string
  stage: Stage
  progress: number
  message?: Text
}

export interface NotAdded {
  name: string
  reason: Text
}

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')

export async function photoId(bytes: ArrayBuffer): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', bytes))
}

export function screenFiles<F extends { name: string; type: string; size: number }>(
  files: readonly F[],
): { accepted: F[]; refused: { name: string; problem: MessageKey }[] } {
  const accepted: F[] = []
  const refused: { name: string; problem: MessageKey }[] = []
  for (const file of files) {
    const problem = uploadProblem(file)
    if (problem) refused.push({ name: file.name, problem })
    else accepted.push(file)
  }
  return { accepted, refused }
}

export function isPending(job: Job): boolean {
  return job.stage === 'uploading' || job.stage === 'processing'
}

export function restoreJobs(jobs: readonly Job[]): Job[] {
  return jobs.map((job) => (isPending(job) ? { ...job, stage: 'interrupted' } : job))
}
