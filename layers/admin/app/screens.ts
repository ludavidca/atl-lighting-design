export type Screen = 'phone' | 'loading' | 'sign-in' | 'denied' | 'editor'

export type Section = 'projects' | 'news' | 'awards' | 'home' | 'contact' | 'publish' | 'help'

export type SignInStep =
  | { kind: 'phone' }
  | { kind: 'form'; failed: boolean }
  | { kind: 'sent'; email: string }
  | { kind: 'need-email' }
  | { kind: 'expired' }
  | { kind: 'denied'; email: string }

export type SiteStatus = 'changes' | 'publishing' | 'failed' | 'up-to-date'
