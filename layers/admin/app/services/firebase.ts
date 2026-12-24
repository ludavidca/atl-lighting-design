import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  connectAuthEmulator,
  getAuth,
  initializeRecaptchaConfig,
  isSignInWithEmailLink,
  onIdTokenChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import {
  connectStorageEmulator,
  getBytes,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytesResumable,
} from 'firebase/storage'
import type { Image, Text } from '../../../../shared/schema/content'
import { isEditor, sentWithin, type SendFailure } from '../logic/sign-in'
import { photoFolder, photoWidths } from '../../../../shared/schema/photos'
import type {
  ContentSnapshot,
  PublishRequest,
  PublishResult,
  PublishStatus,
  ListedVersion,
} from '../../../../shared/schema/publish'

export type Account =
  { kind: 'signed-out' } | { kind: 'denied'; email: string } | { kind: 'editor'; email: string }

export type LinkOutcome = 'signed-in' | 'need-email' | 'expired' | 'not-a-link'

export type PhotoState =
  | { kind: 'ready'; width: number; height: number }
  | { kind: 'refused'; message: Text }
  | { kind: 'waiting' }

export class ServiceError extends Error {
  constructor(readonly text: Text | undefined) {
    super(text?.en ?? 'service error')
  }
}

const HOSTING_CONFIG = '/__/firebase/init.json'
const EMULATOR_PROJECT = import.meta.env.ATL_EMULATOR_PROJECT
const [AUTH_PORT, FUNCTIONS_PORT, STORAGE_PORT] = import.meta.env.ATL_EMULATOR_PORTS.split(',').map(
  Number,
)
const EMULATOR_HOST = '127.0.0.1'
const EMAIL_KEY = 'atl-editor-sign-in-email'
const SEND_TIMEOUT_MS = 15_000
export type PhotoSize = 'thumb' | 'large'
const WIDTHS: Record<PhotoSize, number> = { thumb: 480, large: 1600 }

async function config(): Promise<FirebaseOptions> {
  const response = await fetch(HOSTING_CONFIG).catch(() => undefined)
  if (response?.ok) return (await response.json()) as FirebaseOptions
  if (!EMULATOR_PROJECT) throw new Error('no Firebase configuration')
  return {
    projectId: EMULATOR_PROJECT,
    apiKey: 'demo-key',
    authDomain: EMULATOR_HOST,
    storageBucket: `${EMULATOR_PROJECT}.appspot.com`,
  }
}

const isText = (value: unknown): value is Text =>
  typeof value === 'object' && value !== null && 'en' in value && 'cn' in value

function asServiceError(error: unknown): ServiceError {
  const details = (error as { details?: unknown } | null)?.details
  return new ServiceError(isText(details) ? details : undefined)
}

export async function connect() {
  const options = await config()
  const app = initializeApp(options)
  const auth = getAuth(app)
  const functions = getFunctions(app)
  const storage = getStorage(app)
  if (!EMULATOR_PROJECT) void initializeRecaptchaConfig(auth).catch(() => undefined)
  if (EMULATOR_PROJECT) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${String(AUTH_PORT)}`, {
      disableWarnings: true,
    })
    connectFunctionsEmulator(functions, EMULATOR_HOST, FUNCTIONS_PORT ?? 0)
    connectStorageEmulator(storage, EMULATOR_HOST, STORAGE_PORT ?? 0)
  }

  const call = async <T>(name: string, data: unknown): Promise<T> => {
    try {
      return (await httpsCallable<unknown, T>(functions, name)(data)).data
    } catch (error) {
      throw asServiceError(error)
    }
  }

  const readJson = async (path: string): Promise<unknown> => {
    try {
      return JSON.parse(new TextDecoder().decode(await getBytes(ref(storage, path))))
    } catch {
      return undefined
    }
  }

  return {
    watchAccount(listener: (account: Account) => void): () => void {
      return onIdTokenChanged(auth, (user) => {
        if (!user?.email) {
          listener({ kind: 'signed-out' })
          return
        }
        const email = user.email
        void user.getIdTokenResult().then(({ claims }) => {
          const editor = isEditor(email, user.emailVerified, claims)
          listener(editor ? { kind: 'editor', email } : { kind: 'denied', email })
        })
      })
    },

    async sendLink(email: string, lang: 'en' | 'cn'): Promise<'sent' | SendFailure> {
      auth.languageCode = lang === 'cn' ? 'zh-CN' : 'en'
      const outcome = await sentWithin(
        () =>
          sendSignInLinkToEmail(auth, email, {
            url: `${location.origin}/admin`,
            handleCodeInApp: true,
          }),
        SEND_TIMEOUT_MS,
      )
      if (outcome === 'sent') localStorage.setItem(EMAIL_KEY, email)
      return outcome
    },

    async finishLink(href: string, typed?: string): Promise<LinkOutcome> {
      if (!isSignInWithEmailLink(auth, href)) return 'not-a-link'
      const email = typed ?? localStorage.getItem(EMAIL_KEY)
      if (!email) return 'need-email'
      try {
        await signInWithEmailLink(auth, email, href)
      } catch {
        return 'expired'
      }
      localStorage.removeItem(EMAIL_KEY)
      return 'signed-in'
    },

    signOut: () => firebaseSignOut(auth),

    loadContent: (commit?: string) =>
      call<ContentSnapshot>('loadContent', commit === undefined ? null : { commit }),
    listVersions: () => call<ListedVersion[]>('listVersions', null),
    publish: (request: PublishRequest) => call<PublishResult>('publish', request),
    publishStatus: async (commit: string) =>
      (await call<{ status: PublishStatus }>('publishStatus', { commit })).status,
    photoEdited: (image: Image) => call<unknown>('photoEdited', image),

    async photoState(folder: string, id: string): Promise<PhotoState> {
      const meta = (await readJson(`derived/${folder}/meta.json`)) as
        { width: number; height: number } | undefined
      if (meta) return { kind: 'ready', width: meta.width, height: meta.height }
      const refused = await readJson(`derived/${id}/error.json`)
      return isText(refused) ? { kind: 'refused', message: refused } : { kind: 'waiting' }
    },

    upload(id: string, file: Blob, progress: (percent: number) => void): Promise<void> {
      const task = uploadBytesResumable(ref(storage, `originals/${id}`), file, {
        contentType: file.type,
      })
      return new Promise((resolve, reject) => {
        task.on(
          'state_changed',
          (snapshot) => {
            progress((snapshot.bytesTransferred / Math.max(1, snapshot.totalBytes)) * 100)
          },
          (error) => {
            reject(asServiceError(error))
          },
          () => {
            resolve()
          },
        )
      })
    },

    photoUrl(image: Image, size: PhotoSize): Promise<string> {
      const width =
        photoWidths(image).find((item) => item >= WIDTHS[size]) ?? photoWidths(image).at(-1)
      return getDownloadURL(ref(storage, `derived/${photoFolder(image)}/${String(width)}.webp`))
    },
  }
}

export type Services = Awaited<ReturnType<typeof connect>>
