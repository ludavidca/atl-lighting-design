import { setGlobalOptions } from 'firebase-functions'

setGlobalOptions({ serviceAccount: 'functions-runtime@' })

export * from './photos'
export * from './editor'
