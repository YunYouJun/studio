import { access, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const serverDirCandidates = [
  fileURLToPath(new URL('../.output/server/', import.meta.url)),
  fileURLToPath(new URL('../.edgeone/cloud-functions/ssr-node/', import.meta.url)),
]
const absoluteNodeModuleImports = [
  /\bfrom ['"]\/[^'"]*node_modules\//,
  /\bimport\(['"]\/[^'"]*node_modules\//,
]

async function listModules(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const modules = []

  for (const entry of entries) {
    const path = join(directory, entry.name)
    if (entry.isDirectory())
      modules.push(...await listModules(path))
    else if (entry.isFile() && entry.name.endsWith('.mjs'))
      modules.push(path)
  }

  return modules
}

async function resolveServerDir() {
  for (const candidate of serverDirCandidates) {
    try {
      await access(candidate)
      return candidate
    }
    catch {}
  }

  throw new Error(`Cannot find Nuxt server bundle in:\n${serverDirCandidates.join('\n')}`)
}

const invalidModules = []
const serverDir = await resolveServerDir()
for (const modulePath of await listModules(serverDir)) {
  const source = await readFile(modulePath, 'utf8')
  if (absoluteNodeModuleImports.some(pattern => pattern.test(source)))
    invalidModules.push(modulePath)
}

if (invalidModules.length > 0) {
  throw new Error(`Server bundle contains machine-local node_modules imports:\n${invalidModules.join('\n')}`)
}

console.log('Verified server bundle has no machine-local node_modules imports')
