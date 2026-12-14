import { computed, onMounted, ref } from 'vue'
import type { Screen, Section, SignInStep, SiteStatus } from '../screens'
import type { WordKey } from '../words'
import { startEditor, useEditor } from './editor'

const HANDHELD = '(max-width: 599px), (hover: none) and (pointer: coarse) and (max-width: 1400px)'

const step = ref<SignInStep>({ kind: 'form', failed: false })
const handheld = ref(false)
let linkChecked = false
let watchingSize = false

export function useEditorPage(section: Section, back?: { to: string; label: WordKey }) {
  const editor = useEditor()
  const router = useRouter()

  async function checkLink() {
    if (linkChecked) return
    linkChecked = true
    const outcome = await editor.finishLink(location.href)
    if (outcome === 'need-email') step.value = { kind: 'need-email' }
    if (outcome === 'expired') step.value = { kind: 'expired' }
    if (outcome === 'signed-in' || outcome === 'expired') await router.replace({ query: {} })
  }

  onMounted(async () => {
    const query = matchMedia(HANDHELD)
    handheld.value = query.matches
    if (!watchingSize) {
      watchingSize = true
      query.addEventListener('change', () => {
        handheld.value = query.matches
      })
    }
    await startEditor()
    if (!handheld.value) await checkLink()
  })

  const screen = computed<Screen>(() => {
    if (handheld.value) return 'phone'
    const kind = editor.account.value.kind
    if (kind === 'loading') return 'loading'
    if (kind === 'signed-out') return 'sign-in'
    if (kind === 'denied') return 'denied'
    return editor.draft.value ? 'editor' : 'loading'
  })

  const signInStep = computed<SignInStep>(() => {
    if (screen.value === 'phone') return { kind: 'phone' }
    const account = editor.account.value
    if (account.kind === 'denied') return { kind: 'denied', email: account.email }
    return step.value
  })

  const status = computed<SiteStatus>(() => {
    const kind = editor.publishing.value.kind
    if (editor.changeCount.value > 0) return 'changes'
    if (kind === 'sending' || kind === 'saved' || kind === 'building') return 'publishing'
    return kind === 'failed' ? 'failed' : 'up-to-date'
  })

  return {
    editor,
    frame: computed(() => ({
      screen: screen.value,
      lang: editor.lang.value,
      section,
      back,
      changes: editor.changeCount.value,
      status: status.value,
      online: editor.online.value,
      loadFailed: editor.loading.value === 'failed',
    })),
    signInStep,
    onFrame: {
      language: () => {
        editor.lang.value = editor.lang.value === 'cn' ? 'en' : 'cn'
      },
      signOut: () => {
        step.value = { kind: 'form', failed: false }
        void editor.signOut()
      },
      reload: () => {
        void editor.load()
      },
    },
    onSignIn: {
      send: async (email: string) => {
        try {
          await editor.sendLink(email)
          step.value = { kind: 'sent', email }
        } catch {
          step.value = { kind: 'form', failed: true }
        }
      },
      confirm: async (email: string) => {
        const outcome = await editor.finishLink(location.href, email)
        step.value = outcome === 'expired' ? { kind: 'expired' } : { kind: 'form', failed: false }
        await router.replace({ query: {} })
      },
      again: () => {
        step.value = { kind: 'form', failed: false }
      },
    },
  }
}
