import type { AgentProject, AgentReview } from '../../shared/agent'
import type { Control } from './drive-releases/source'
import { stat } from 'node:fs/promises'
import { projectKey } from '../../shared/drive-releases'
import { candidates, check, fileHash, validatePack } from './drive-releases/source'

// Range requests for the same movie reuse its verification only while the
// local file identity and timestamps match. Drive writes always hash fresh bytes.
const hashes = new Map<string, Promise<string>>()
async function reviewHash(path: string) {
  const s = await stat(path, { bigint: true })
  const key = JSON.stringify([path, ...[s.dev, s.ino, s.size, s.ctimeNs, s.mtimeNs].map(String)])
  const prior = hashes.get(key)
  if (prior)
    return prior
  if (hashes.size >= 128)
    hashes.delete(hashes.keys().next().value!)
  const result = fileHash(path).catch((error) => {
    hashes.delete(key)
    throw error
  })
  hashes.set(key, result)
  return result
}

export async function agentProjects(root: string, controls: Control[]) {
  const found = await candidates(root, controls)
  const projects = new Map<string, AgentProject>()
  const ordered = [...controls].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  for (const c of ordered) {
    if (!c.projectId || !projectKey.safeParse(c.projectId).success || projects.has(c.projectId))
      continue
    const item = found.get(c.projectId)
    projects.set(c.projectId, {
      projectId: c.projectId,
      title: item?.title ?? c.title,
      campaignId: item?.campaignId ?? c.id,
      version: item?.version,
    })
  }
  return [...projects.values()].sort((a, b) => Number(!!b.version) - Number(!!a.version))
}

export async function reviewPack(root: string, controls: Control[], projectId: string) {
  const item = (await candidates(root, controls.filter(c => c.projectId === projectId))).get(projectId)
  check(item, '该项目暂无带校验清单的定稿')
  const { campaignId, title, version } = item
  const files = await validatePack(item, undefined, reviewHash)
  const videos = files.flatMap(({ video, bytes, sha256 }) => {
    if (!video)
      return []
    const query = new URLSearchParams({ projectId, asset: video.id, sha256 })
    return [{ ...video, bytes, sha256, url: `/api/agent/video?${query}` }]
  })
  const review: AgentReview = { projectId, campaignId, title, version, videos }
  return {
    review,
    videoPath(asset: string, hash: string) {
      const file = files.find(f => f.video?.id === asset && f.sha256 === hash)
      check(file, '视频版本已变化，请重新加载定稿')
      return file.path
    },
  }
}
