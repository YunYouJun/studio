import type cloudbaseSdk from '@cloudbase/js-sdk'
import { createRequire } from 'node:module'

const studioRequire = createRequire(import.meta.url)

export async function createCloudbaseDatabase(environment: string) {
  await import('ws')
  // The SDK's Node ESM build passes a read-only fs namespace to graceful-fs.
  const cloudbase = studioRequire('@cloudbase/js-sdk') as typeof cloudbaseSdk
  return cloudbase.init({ env: environment }).database()
}
