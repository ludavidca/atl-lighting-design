import { computed, nextTick, onMounted, ref, watchEffect } from 'vue'
import type { PreviewPage } from '../logic/preview'
import type { PreviewView, Screen, Section, SignInStep, SiteStatus } from '../screens'
import type { WordKey } from '../words'
import { startEditor, useEditor } from './editor'

export async function focusNewest(section: string) {
  await nextTick()
  document
    .querySelector<HTMLElement>(`#${section} .listitem:last-child :is(input, textarea)`)
    ?.focus()
}

const HANDHELD = '(max-width: 599px), (hover: none) and (pointer: coarse) and (max-width: 1400px)'

const step = ref<SignInStep>({ kind: 'form', problem: 'none' })
const handheld = ref(false)
let linkChecked = false
let watchingSize = false

export function useEditorPage(section: Section, back?: { to: string; label: WordKey }) {
  const editor = useEditor()
  const router = useRouter()
  const route = useRoute()
  const previewPage = (): PreviewPage =>
    section === 'projects' && typeof route.params.slug === 'string'
      ? { kind: 'project', slug: route.params.slug }
      : { kind: 'projects' }
  watchEffect(() => {
    if (editor.preview.value) editor.writePreview(previewPage())
  })

  async function checkLink() {
    if (linkChecked) return
    linkChecked = true
    const outcome = await editor.finishLink(location.href)
    if (outcome === 'not-a-link') step.value = { kind: 'form', problem: 'none' }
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
    const linking = new URL(location.href).searchParams.get('mode') === 'signIn'
    if (linking && !handheld.value && !linkChecked) step.value = { kind: 'signing-in' }
    await startEditor()
    if (!handheld.value) await checkLink()
  })

  const screen = computed<Screen>(() => {
    if (handheld.value) return 'phone'
    const kind = editor.account.value.kind
    if (kind === 'loading') return 'loading'
    if (kind === 'unavailable') return 'unavailable'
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
    if (kind === 'unchecked' || kind === 'failed') return kind
    return 'up-to-date'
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
      preview: editor.preview.value?.view ?? null,
      notAdded: editor.notAdded.value,
      canUndo: editor.canUndo.value,
      undoLabel: editor.undoLabel.value,
    })),
    signInStep,
    onFrame: {
      language: () => {
        editor.lang.value = editor.lang.value === 'cn' ? 'en' : 'cn'
      },
      signOut: () => {
        step.value = { kind: 'form', problem: 'none' }
        void editor.signOut()
      },
      reload: () => {
        void editor.load()
      },
      preview: () => {
        editor.showDraftPreview()
      },
      previewLanguage: (lang: PreviewView['lang']) => {
        const view = editor.preview.value?.view
        if (view) editor.setPreviewView({ ...view, lang })
      },
      previewDevice: (device: PreviewView['device']) => {
        const view = editor.preview.value?.view
        if (view) editor.setPreviewView({ ...view, device })
      },
      closePreview: () => {
        editor.setPreviewView(null)
      },
      undo: () => {
        editor.undo()
      },
      closeNotAdded: () => {
        editor.notAdded.value = []
      },
    },
    onSignIn: {
      send: async (email: string) => {
        const outcome = await editor.sendLink(email)
        step.value =
          outcome === 'sent' ? { kind: 'sent', email } : { kind: 'form', problem: outcome }
      },
      confirm: async (email: string) => {
        const outcome = await editor.finishLink(location.href, email)
        step.value = outcome === 'expired' ? { kind: 'expired' } : { kind: 'form', problem: 'none' }
        await router.replace({ query: {} })
      },
      again: () => {
        step.value = { kind: 'form', problem: 'none' }
      },
    },
  }
}
