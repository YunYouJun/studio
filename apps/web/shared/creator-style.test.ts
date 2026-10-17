import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCreatorStyleHandoff, parseCreatorStyle } from './creator-style'

const source = readFileSync(new URL('../../../DESIGN.md', import.meta.url), 'utf8')

describe('creator style source and handoff', () => {
  it('loads the adopted visual baseline with its recorded scope and review reference', () => {
    const { profile, markdown } = parseCreatorStyle(source)
    expect(profile['x-video'].direction).toBe('蓝白、轻松自嘲、温暖收尾')
    expect(profile['x-video'].staticStatus).not.toBe('unverified')
    expect(profile['x-video'].character.presentation).toBe('chibi')
    expect(profile['x-video'].character.adoption?.status).toBe('adopted')
    expect(profile['x-video'].status).toBe('baseline')
    expect(profile['x-video'].staticStatus).toBe('adopted')
    expect(profile['x-video'].motionStatus).toBe('adopted')
    expect(profile['x-video'].expressions?.status).toBe('adopted')
    expect(profile['x-video'].visualAdoption?.evidence).toBe('其他表情、静态排版、动态节奏 可以先确定？')
    expect(profile['x-video'].visualAdoption?.referenceMotionSha256).toBe('7458f6ae2590d93b818c626569e30d4a1b00fbeb5149d1c0a4e8589ff67f9dd0')
    expect(profile['x-video'].character.url).toMatch(/^\/api\/style-media\/[a-f0-9]{64}\.png$/u)
    expect(markdown.startsWith('# 小云梦工坊')).toBe(true)
    const handoff = buildCreatorStyleHandoff(source)
    expect(handoff).toContain(profile.colors.primary)
    expect(handoff).toContain(profile['x-video'].revision)
    expect(handoff).toContain('冲突时保留已采用决定')
    expect(handoff).toContain('角色外观已采用')
    expect(handoff).toContain(profile['x-video'].character.adoption!.scope)
    expect(handoff).toContain(`动态状态：${profile['x-video'].motionStatus}`)
    expect(handoff).toContain('表情扩展状态：adopted')
    expect(handoff).toContain('视觉采用（2026-09-30）')
    expect(handoff).toContain('不含声音')
    expect(handoff.length).toBeLessThanOrEqual(4000)
  })

  it('validates expression identity and hash bindings independently of character adoption', () => {
    const { profile } = parseCreatorStyle(source)
    const expressions = profile['x-video'].expressions!
    expect(expressions.assets.find(asset => asset.id === 'normal')?.status).toBe('adopted')
    expressions.status = 'ready-for-review'
    expressions.assets[1]!.status = 'ready-for-review'
    const encode = () => `---\n${JSON.stringify(profile)}\n---\n# Sample`
    expect(parseCreatorStyle(encode()).profile['x-video'].expressions?.assets[1]?.status).toBe('ready-for-review')
    expect(buildCreatorStyleHandoff(encode())).toContain('表情扩展状态：ready-for-review')
    expressions.assets[1]!.sha256 = 'a'.repeat(64)
    expect(() => parseCreatorStyle(encode())).toThrow('表情素材地址与哈希')
    expressions.assets[1] = { ...expressions.assets[0]! }
    expect(() => parseCreatorStyle(encode())).toThrow('表情 ID 不能重复')
  })

  it('rejects missing front matter, invalid colors and duplicate sample identities', () => {
    expect(() => parseCreatorStyle('# Missing metadata')).toThrow('front matter')
    expect(() => parseCreatorStyle(source.replace('#2578B8', 'url(unsafe)'))).toThrow()
    expect(() => parseCreatorStyle(source.replace(/\/api\/style-media\/[a-f0-9]{64}\.png/u, '/api/style-media/../../private.png'))).toThrow()
    expect(() => parseCreatorStyle(source.replace(/"sha256": "[a-f0-9]{64}"/u, `"sha256": "${'a'.repeat(64)}"`))).toThrow('哈希')
    expect(() => parseCreatorStyle(source.replace('"id": "closing"', '"id": "opening"'))).toThrow('ID 不能重复')
    const { profile } = parseCreatorStyle(source)
    delete profile['x-video'].motion
    expect(() => parseCreatorStyle(`---\n${JSON.stringify(profile)}\n---\n# Sample`)).toThrow('对应样片')
  })
})
