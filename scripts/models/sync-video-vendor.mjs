#!/usr/bin/env node
/**
 * Sync canonical Studio shared assets from `.studio/models/` into a self-contained
 * HyperFrames video directory under `.studio/videos/<video-slug>/assets/vendor/`.
 *
 * Usage:
 *   node scripts/models/sync-video-vendor.mjs <video-slug> [--with-3d] [--only stage,q5,ui]
 *
 * Defaults:
 *   - Always syncs `ui` (`liquid-glass.js`, `motion-kit.js`, `gsap-3.14.2.min.js`).
 *   - Syncs `stage` (`keynote-studio`) and `q5` (`xiaoyun-q5`) when `--with-3d` is passed
 *     or when `assets/vendor/keynote-studio` already exists in the target video dir.
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..', '..')

const args = process.argv.slice(2)
const slug = args.find(a => !a.startsWith('--'))?.trim()
if (!slug) {
  console.error('Usage: node scripts/models/sync-video-vendor.mjs <video-slug> [--with-3d] [--only stage,q5,ui]')
  process.exit(1)
}

const with3d = args.includes('--with-3d')
const onlyFlag = args.find(a => a.startsWith('--only='))?.slice('--only='.length)
  ?? (args.includes('--only') ? args[args.indexOf('--only') + 1] : null)

const videoDir = path.join(REPO_ROOT, '.studio', 'videos', slug)
if (!fs.existsSync(videoDir)) {
  console.error(`Video directory not found: ${videoDir}`)
  process.exit(1)
}

const stageSrc = path.join(REPO_ROOT, '.studio', 'models', 'scenes', 'keynote-studio')
const stageDst = path.join(videoDir, 'assets', 'vendor', 'keynote-studio')
const q5Src = path.join(REPO_ROOT, '.studio', 'models', 'characters', 'xiaoyun-q5')
const q5Dst = path.join(videoDir, 'assets', 'vendor', 'xiaoyun-q5')
const uiSrc = path.join(REPO_ROOT, '.studio', 'models', 'ui')
const uiDst = path.join(videoDir, 'assets', 'vendor')

const requested = onlyFlag
  ? new Set(onlyFlag.split(',').map(s => s.trim()).filter(Boolean))
  : new Set(['ui', ...((with3d || fs.existsSync(stageDst)) ? ['stage', 'q5'] : [])])

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.copyFileSync(src, dst)
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  fs.cpSync(src, dst, { recursive: true, force: true })
}

if (requested.has('stage')) {
  let stageCount = 0
  for (const file of ['keynote-studio.glb', 'keynote-studio-engine.js']) {
    const src = path.join(stageSrc, file)
    if (!fs.existsSync(src))
      throw new Error(`Missing canonical stage asset: ${src}`)
    copyFile(src, path.join(stageDst, file))
    stageCount++
  }
  const vendorSrc = path.join(stageSrc, 'vendor')
  copyDir(vendorSrc, path.join(stageDst, 'vendor'))
  console.log(`[sync-video-vendor] keynote-studio -> ${path.relative(REPO_ROOT, stageDst)} (${stageCount} core files + ${fs.readdirSync(vendorSrc).length} vendor files)`)
}

if (requested.has('q5')) {
  if (fs.existsSync(q5Src)) {
    copyDir(q5Src, q5Dst)
    console.log(`[sync-video-vendor] xiaoyun-q5 -> ${path.relative(REPO_ROOT, q5Dst)} (${fs.readdirSync(q5Src).length} files)`)
  }
  else {
    console.warn(`[sync-video-vendor] skipped xiaoyun-q5 (missing: ${q5Src})`)
  }
}

if (requested.has('ui')) {
  if (fs.existsSync(uiSrc)) {
    const files = fs.readdirSync(uiSrc)
    for (const file of files) {
      copyFile(path.join(uiSrc, file), path.join(uiDst, file))
    }
    console.log(`[sync-video-vendor] ui -> ${path.relative(REPO_ROOT, uiDst)} (${files.length} files: ${files.join(', ')})`)
  }
  else {
    console.warn(`[sync-video-vendor] skipped ui (missing: ${uiSrc})`)
  }
}
