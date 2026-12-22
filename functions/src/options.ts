import { setGlobalOptions } from 'firebase-functions'
import { expr, projectID } from 'firebase-functions/params'

setGlobalOptions({ serviceAccount: expr`functions-runtime@${projectID}.iam.gserviceaccount.com` })
