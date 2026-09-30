import type { CharacterAssets, CharacterRig, XiaoyunMotion } from './types'
import { COMPOSITION_ID } from './constants'
import { parseMotion } from './schema'

const round = (value: number) => Number(value.toFixed(5))

export function compileMotion(input: XiaoyunMotion, rig: CharacterRig) {
  const motion = parseMotion(input)
  const lines = ['const tl = gsap.timeline({paused:true});']
  const seconds = (value: number) => round(value / motion.speed)
  function emit(target: string, values: Record<string, unknown>, at: number, method = 'to') {
    const scaled = typeof values.duration === 'number' ? { ...values, duration: seconds(values.duration) } : values
    lines.push(`tl.${method}(${JSON.stringify(target)},${JSON.stringify(scaled)},${seconds(at)});`)
  }
  lines.push(`gsap.set('#sway-pose',${JSON.stringify({ svgOrigin: rig.pivot, rotation: 0, x: 0, y: 0, scaleX: 1, scaleY: 1 })});`)
  if (motion.sway.enabled) {
    for (const pose of motion.sway.poses) {
      const gain = motion.sway.intensity
      emit('#sway-pose', { duration: pose.duration, rotation: round(pose.rotation * gain), x: round(pose.x * gain), y: round(pose.y * gain), scaleX: round(1 + (pose.scaleX - 1) * gain), scaleY: round(1 + (pose.scaleY - 1) * gain), ease: motion.sway.ease }, pose.at)
    }
  }
  if (motion.hair.enabled) {
    for (const field of rig.hair) {
      for (const stop of motion.hair.stops)
        emit(`#follow-${field.name}`, { duration: stop.duration, attr: { scale: round(stop.scale * field.gain * motion.hair.intensity) }, ease: motion.hair.ease }, stop.at + field.delay)
    }
  }
  for (const [name, region] of Object.entries(rig.features)) {
    lines.push(`gsap.set('#${name}-open',${JSON.stringify({ svgOrigin: region.origin, scaleX: 1, scaleY: 1, opacity: 1 })});`)
    lines.push(`gsap.set('#${name}-closed',{opacity:0});`)
  }
  if (motion.blink.enabled) {
    for (const start of motion.blink.times) {
      for (const [name, delay] of [['left', 0], ['right', motion.blink.rightDelay]] as const) {
        const at = start + delay
        const shut = at + motion.blink.close
        const reopen = shut + motion.blink.hold
        emit(`#feature-${name}`, { opacity: 1 }, at, 'set')
        emit(`#${name}-open`, { duration: motion.blink.close, scaleY: 0.075, ease: motion.blink.closeEase }, at)
        emit(`#${name}-open`, { opacity: 0 }, shut, 'set')
        emit(`#${name}-closed`, { opacity: 1 }, shut, 'set')
        emit(`#${name}-open`, { opacity: 1 }, reopen, 'set')
        emit(`#${name}-closed`, { opacity: 0 }, reopen, 'set')
        emit(`#${name}-open`, { duration: motion.blink.open, scaleY: 1, ease: motion.blink.openEase }, reopen)
        emit(`#feature-${name}`, { opacity: 0 }, reopen + motion.blink.open + 0.01, 'set')
      }
    }
  }
  if (motion.mouth.enabled) {
    for (const window of motion.mouth.windows) {
      emit('#feature-mouth', { opacity: 1 }, window.start, 'set')
      emit('#feature-mouth', { opacity: 0 }, window.end, 'set')
    }
    for (const stop of motion.mouth.stops)
      emit('#mouth-open', { duration: stop.duration, scaleX: stop.scaleX, scaleY: stop.scaleY, ease: motion.mouth.ease }, stop.at)
    for (const window of motion.mouth.closed) {
      emit('#mouth-open', { duration: 0.025, opacity: 0, ease: 'none' }, window.start)
      emit('#mouth-closed', { duration: 0.025, opacity: 1, ease: 'none' }, window.start)
      emit('#mouth-open', { duration: 0.03, opacity: 1, ease: 'none' }, window.end)
      emit('#mouth-closed', { duration: 0.03, opacity: 0, ease: 'none' }, window.end)
    }
  }
  lines.push(`window.__timelines=window.__timelines||{};window.__timelines[${JSON.stringify(COMPOSITION_ID)}]=tl;`)
  return lines.join('\n')
}

export function compileSvg(assets: CharacterAssets) {
  // Preserve all geometry, gradients and paint order. Each original path is defined once.
  let index = 0
  const art = assets.source.replace(/<\?xml[^>]*>\s*/u, '').replace('<svg ', '<svg id="accepted-art" ').replace(/<path /gu, () => `<path id="art-path-${index++}" `).replace(/>\s+</gu, '><')
  const usePaths = (indices: number[]) => indices.map(i => `<use href="#art-path-${i}"/>`).join('')
  const rig = assets.rig
  const original = (indices: number[], clip: string) => `<g clip-path="url(#feature-clip-${clip})"><g transform="scale(${rig.sourceScale})" opacity="${rig.sourceOpacity}">${usePaths(indices)}</g></g>`
  const clips = `${Object.entries(rig.features).map(([name, region]) => `<clipPath id="feature-clip-${name}"><path d="${region.mask}"/></clipPath>`).join('')
  }<clipPath id="feature-clip-hair-occlusion"><path d="${rig.hairOcclusion.mask}"/></clipPath>`
  const face = Object.entries(rig.features).map(([name, region]) => `<g id="feature-${name}" opacity="0"><path d="${region.mask}" fill="#fdf0e8"/><g id="${name}-open" data-layout-allow-orbit="">${original(region.indices, name)}</g><g id="${name}-closed" opacity="0" fill="none" stroke="${name === 'mouth' ? '#9d5a59' : '#153454'}" stroke-width="${name === 'mouth' ? '3.3' : '5.8'}" stroke-linecap="round" stroke-linejoin="round"><path d="${region.closed}"/>${region.lash ? `<path d="${region.lash}" stroke-width="3.6"/>` : ''}</g>${name === 'right' ? original(rig.hairOcclusion.indices, 'hair-occlusion') : ''}</g>`).join('')
  const maps = Object.fromEntries(rig.hair.map(field => [field.name, `<svg xmlns="http://www.w3.org/2000/svg" width="1144" height="1375" viewBox="0 0 1144 1375"><defs><linearGradient id="weight" gradientUnits="userSpaceOnUse" ${field.gradient}><stop offset="0" stop-color="#808080"/><stop offset="1" stop-color="#ff8080"/></linearGradient><filter id="soft" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="10"/></filter></defs><rect width="1144" height="1375" fill="#808080"/><g fill="url(#weight)" filter="url(#soft)"><path d="${field.geometry}"/></g></svg>`]))
  const fields = rig.hair.map((field, i) => `<feImage href="assets/${field.name}-map.svg" x="0" y="0" width="1144" height="1375" preserveAspectRatio="none" result="${field.name}-raw"/><feComponentTransfer in="${field.name}-raw" result="${field.name}-field"><feFuncR type="linear" slope="1" intercept="-0.00196078431372549"/><feFuncG type="linear" slope="1" intercept="-0.00196078431372549"/></feComponentTransfer><feDisplacementMap id="follow-${field.name}" in="${i === 0 ? 'SourceGraphic' : `${rig.hair[i - 1].name}-out`}" in2="${field.name}-field" scale="0" xChannelSelector="R" yChannelSelector="G" result="${field.name}-out"/>`).join('')
  return { art, clips, face, fields, maps, pathCount: index }
}

export function buildComposition(assets: CharacterAssets, input: XiaoyunMotion) {
  const motion = parseMotion(input)
  if (motion.asset.sha256 !== assets.sourceSha256 || assets.rig.sourceSha256 !== assets.sourceSha256)
    throw new Error('Motion, rig and artwork hashes do not match')
  const svg = compileSvg(assets)
  const inner = `<g id="sway-pose" data-layout-allow-orbit=""><g id="secondary-motion" ${motion.hair.enabled ? 'filter="url(#secondary-follow)"' : ''}>${svg.art}</g><g id="face-performance">${svg.face}</g></g>`
  const scene = `<svg id="scene" viewBox="0 0 1920 1080" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-label="左侧为静态原貌，右侧为动作预览"><defs>${svg.clips}</defs><svg x="185" y="145" width="640" height="769" viewBox="0 0 1144 1375"><use href="#accepted-art"/></svg><svg id="animated-stage" x="1080" y="145" width="640" height="769" viewBox="0 0 1144 1375" overflow="visible"><defs><filter id="secondary-follow" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="-60" y="-60" width="1264" height="1495" color-interpolation-filters="sRGB">${svg.fields}</filter></defs>${inner}</svg></svg>`
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小云动作预览</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}body{background:#f7fbff}[data-composition-id]{position:relative;width:100%;height:100%;overflow:hidden}</style></head><body><div data-composition-id="${COMPOSITION_ID}" data-width="1920" data-height="1080" data-duration="${round(motion.duration / motion.speed)}">${scene}</div><script src="assets/gsap.min.js"></script><script>${compileMotion(motion, assets.rig)}</script></body></html>`
  return { html, maps: svg.maps, duration: round(motion.duration / motion.speed), pathCount: svg.pathCount }
}
