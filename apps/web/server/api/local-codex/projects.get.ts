import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { createProjectIdFromUrl } from '@yunyoujun/studio-core'
import { defineEventHandler } from 'h3'
import { z } from 'zod'
import { getLocalGitWorkspaceStore } from '../../utils/campaign-workspace-resolver'
import { requireLocalCodexAccess } from '../../utils/local-codex-access'

const webUrl = z.string().url().refine(value => ['http:', 'https:'].includes(new URL(value).protocol))
const manifestSchema = z.object({
  title: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  canonicalUrl: webUrl,
  websiteUrl: webUrl.optional(),
  iconUrl: webUrl.optional(),
  description: z.string().default(''),
  campaigns: z.array(z.object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,95}$/u),
    title: z.string().min(1),
    summary: z.string().default(''),
  })).default([]),
})

export default defineEventHandler(async (event) => {
  await requireLocalCodexAccess(event)
  const store = await getLocalGitWorkspaceStore(event)
  const root = await realpath(store.repositoryPath)
  const directory = join(root, 'projects')
  const entries = await readdir(directory, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT')
      return []
    throw error
  })
  return Promise.all(entries.filter(entry => entry.isFile() && entry.name.endsWith('.json')).map(async (entry) => {
    const path = await realpath(join(directory, entry.name))
    const within = relative(root, path)
    if (within === '..' || within.startsWith(`..${sep}`))
      throw new Error('Project manifest is outside the content repository')
    if ((await stat(path)).size > 1024 * 1024)
      throw new Error('Project manifest is too large')
    const manifest = manifestSchema.parse(JSON.parse(await readFile(path, 'utf8')))
    return { ...manifest, id: createProjectIdFromUrl(manifest.canonicalUrl), createdAt: '', updatedAt: '', revision: 1 }
  }))
})
