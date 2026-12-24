import type { SendFailure } from './logic/sign-in'

export type Screen = 'phone' | 'loading' | 'unavailable' | 'sign-in' | 'denied' | 'editor'

export type Section = 'projects' | 'news' | 'awards' | 'home' | 'contact' | 'publish' | 'help'

export type SignInStep =
  | { kind: 'phone' }
  | { kind: 'signing-in' }
  | { kind: 'form'; problem: 'none' | SendFailure }
  | { kind: 'sent'; email: string }
  | { kind: 'need-email' }
  | { kind: 'expired' }
  | { kind: 'denied'; email: string }

export type Device = 'computer' | 'phone'

export interface PreviewView {
  lang: 'en' | 'cn'
  device: Device
  content: 'draft' | 'earlier'
}

export type SiteStatus = 'changes' | 'publishing' | 'unchecked' | 'failed' | 'up-to-date'
