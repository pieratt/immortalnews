#!/usr/bin/env -S npx tsx
// scripts/preflight.ts — pre-flight pipeline health check.
//
// Run before nuking the library and going 0→1. Verifies every
// external dependency (Cohere, Anthropic, OpenAI, Cloudinary,
// Postgres) is reachable AND that the SDK + model IDs we use still
// resolve. Each check is fast (single API ping where possible) so
// the whole script lands in ~10s.
//
// Usage:
//   npx tsx scripts/preflight.ts
//
// .env.local and .env are auto-loaded at the top so you can run this
// script directly without sourcing first.
//
// Exit code:
//   0 — every check passed
//   1 — any check failed (with a numbered summary at the bottom)

// Auto-load env files — .env.local takes precedence (project convention).
import { readFileSync, existsSync } from 'fs'
import { resolve as pathResolve } from 'path'
function loadEnvFile(rel: string) {
  const p = pathResolve(__dirname, '..', rel)
  if (!existsSync(p)) return
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    if (process.env[m[1]] !== undefined) continue   // don't override real env
    let v = m[2]
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1)
    }
    process.env[m[1]] = v
  }
}
loadEnvFile('.env.local')
loadEnvFile('.env')

import { prisma } from '../src/lib/prisma'
import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'

type Result = { name: string; ok: boolean; detail: string }
const results: Result[] = []
const ok = (name: string, detail: string) => results.push({ name, ok: true, detail })
const fail = (name: string, detail: string) => results.push({ name, ok: false, detail })

async function checkEnv() {
  const required = [
    'DATABASE_URL',
    'NEXTAUTH_SECRET',
    'NEXTAUTH_URL',
    'COHERE_API_KEY',
    'ANTHROPIC_API_KEY',
    'OPENAI_API_KEY',
    'CLOUDINARY_URL',
    // CRON_SECRET shields the server-side embed worker chain
    // (/api/embed/loop) and the Vercel cron sweep
    // (/api/cron/embed-sweep). Without it, the chained worker
    // pattern that survives laptop sleep refuses to run.
    'CRON_SECRET',
  ]
  const missing = required.filter(k => !process.env[k])
  if (missing.length) fail('env vars', `missing: ${missing.join(', ')}`)
  else ok('env vars', `${required.length} required keys present`)
}

async function checkDatabase() {
  try {
    const t0 = Date.now()
    const [{ now }] = await prisma.$queryRaw<Array<{ now: Date }>>`SELECT NOW() as now`
    ok('postgres', `connected in ${Date.now()-t0}ms, server time ${now.toISOString()}`)
  } catch (e) {
    fail('postgres', e instanceof Error ? e.message : String(e))
    return
  }

  // Confirm the visual-cluster tables exist (the migration was applied).
  // EmbedJob was added later for the server-side embedding chain.
  try {
    const tables = await prisma.$queryRaw<Array<{ table_name: string }>>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('Image', 'UserCluster', 'CaptureSession', 'UserProfile', 'EmbedJob')
    `
    const found = tables.map(t => t.table_name).sort()
    const expected = ['CaptureSession', 'EmbedJob', 'Image', 'UserCluster', 'UserProfile']
    const missing = expected.filter(t => !found.includes(t))
    if (missing.length) fail('schema', `missing tables: ${missing.join(', ')}`)
    else ok('schema', `all ${expected.length} visual-cluster tables present`)
  } catch (e) {
    fail('schema', e instanceof Error ? e.message : String(e))
  }
}

async function checkCohere() {
  const key = process.env.COHERE_API_KEY
  if (!key) { fail('cohere', 'COHERE_API_KEY missing'); return }

  // Embed a tiny 4x4 grey png so we exercise the real multimodal
  // endpoint without burning more than a fraction of a cent. Cohere
  // rejects images smaller than 2x2, so 4x4 is the comfortable floor.
  const tinyPngDataUri =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAD0lEQVR4nGM4gQQYiOMAAM9hJYGWbiP1AAAAAElFTkSuQmCC'
  try {
    const t0 = Date.now()
    const res = await fetch('https://api.cohere.com/v2/embed', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'embed-english-v3.0',
        input_type: 'image',
        embedding_types: ['float'],
        images: [tinyPngDataUri],
      }),
    })
    if (!res.ok) {
      const txt = await res.text()
      fail('cohere', `HTTP ${res.status}: ${txt.slice(0, 160)}`)
      return
    }
    const j = await res.json() as { embeddings?: { float?: number[][] } }
    const vec = j.embeddings?.float?.[0]
    if (!Array.isArray(vec) || vec.length !== 1024) {
      fail('cohere', `unexpected vector shape: dim=${vec?.length ?? 'null'}`)
      return
    }
    ok('cohere', `embed-english-v3.0 returned 1024-dim vector in ${Date.now()-t0}ms`)
  } catch (e) {
    fail('cohere', e instanceof Error ? e.message : String(e))
  }
}

async function checkAnthropic() {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) { fail('anthropic', 'ANTHROPIC_API_KEY missing'); return }

  // The cluster-naming pipeline uses claude-haiku-4-5-20251001 for
  // vision captioning. The previous codebase pinned the now-retired
  // claude-3-5-haiku-20241022, which silently 404'd and yielded
  // generic "(image, social, platform)" cluster names. Confirm the
  // current model is reachable with a 1-token text request (cheap)
  // and confirm it's in the live model list.
  try {
    const list = await fetch('https://api.anthropic.com/v1/models', {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    })
    if (!list.ok) {
      fail('anthropic', `models list HTTP ${list.status}`)
      return
    }
    const json = await list.json() as { data: Array<{ id: string }> }
    const TARGET = 'claude-haiku-4-5-20251001'
    if (!json.data.some(m => m.id === TARGET)) {
      fail('anthropic', `target model ${TARGET} not in model list — pick a new one from: ${json.data.slice(0,5).map(m=>m.id).join(', ')}`)
      return
    }
    const client = new Anthropic({ apiKey: key })
    const t0 = Date.now()
    const res = await client.messages.create({
      model: TARGET,
      max_tokens: 4,
      messages: [{ role: 'user', content: 'hi' }],
    })
    const text = res.content.find(c => c.type === 'text')
    if (!text || text.type !== 'text') {
      fail('anthropic', 'response had no text block')
      return
    }
    ok('anthropic', `${TARGET} responded in ${Date.now()-t0}ms`)
  } catch (e) {
    fail('anthropic', e instanceof Error ? e.message : String(e))
  }
}

async function checkOpenAI() {
  const key = process.env.OPENAI_API_KEY
  if (!key) { fail('openai', 'OPENAI_API_KEY missing'); return }

  // karpathyNaming uses chat completions. Cheapest model that's
  // always available is gpt-4o-mini — pinging it confirms both auth
  // and that the chat.completions surface is reachable.
  try {
    const client = new OpenAI({ apiKey: key })
    const t0 = Date.now()
    const res = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      max_tokens: 4,
      messages: [{ role: 'user', content: 'hi' }],
    })
    const txt = res.choices[0]?.message?.content
    if (!txt) {
      fail('openai', 'empty completion')
      return
    }
    ok('openai', `gpt-4o-mini responded in ${Date.now()-t0}ms`)
  } catch (e) {
    fail('openai', e instanceof Error ? e.message : String(e))
  }
}

async function checkCloudinary() {
  const url = process.env.CLOUDINARY_URL
  if (!url) { fail('cloudinary', 'CLOUDINARY_URL missing'); return }
  try {
    const u = new URL(url)
    if (u.protocol.replace(':', '') !== 'cloudinary') {
      fail('cloudinary', `URL protocol is ${u.protocol}, expected cloudinary:`)
      return
    }
    const cloudName = u.hostname
    // Cloudinary has no public health endpoint, so we ping the CDN
    // edge for the cloud's transformation namespace. A 401 here means
    // the cloud name is valid (it'd 404 if not).
    const t0 = Date.now()
    const ping = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/resources/image`)
    if (ping.status === 404) {
      fail('cloudinary', `cloud name "${cloudName}" not found`)
      return
    }
    // Any other status means the cloud exists (401/403 means we
    // didn't auth but the cloud is reachable).
    ok('cloudinary', `cloud "${cloudName}" reachable (HTTP ${ping.status}) in ${Date.now()-t0}ms`)
  } catch (e) {
    fail('cloudinary', e instanceof Error ? e.message : String(e))
  }
}

async function checkLibraryState() {
  try {
    const [images, embedded, empty, clusters, sessions, profiles] = await Promise.all([
      prisma.image.count(),
      prisma.image.count({ where: { embeddedAt: { not: null } } }),
      prisma.$queryRaw<Array<{ c: bigint }>>`
        SELECT COUNT(*)::bigint AS c FROM "Image"
        WHERE "embeddedAt" IS NOT NULL AND COALESCE(array_length(embedding, 1), 0) = 0
      `,
      prisma.userCluster.count(),
      prisma.captureSession.count(),
      prisma.userProfile.count(),
    ])
    const emptyN = Number(empty[0]?.c ?? 0)
    ok('library state', `${profiles} profile(s), ${images.toLocaleString()} images (${embedded.toLocaleString()} embedded, ${emptyN.toLocaleString()} empty vec), ${clusters} clusters, ${sessions} capture sessions`)
  } catch (e) {
    fail('library state', e instanceof Error ? e.message : String(e))
  }
}

async function checkExtensionVersion() {
  try {
    const { readFileSync } = await import('fs')
    const { resolve } = await import('path')
    const manifest = JSON.parse(readFileSync(resolve(__dirname, '../extension/manifest.json'), 'utf8'))
    ok('extension', `manifest v${manifest.version} (${manifest.name})`)
  } catch (e) {
    fail('extension', e instanceof Error ? e.message : String(e))
  }
}

async function main() {
  console.log('preflight starting…\n')
  // Run in parallel — independent checks. Each writes its own row.
  await Promise.all([
    checkEnv(),
    checkDatabase(),
    checkCohere(),
    checkAnthropic(),
    checkOpenAI(),
    checkCloudinary(),
    checkLibraryState(),
    checkExtensionVersion(),
  ])

  // Sort by name for stable output, then print.
  results.sort((a, b) => a.name.localeCompare(b.name))
  const width = Math.max(...results.map(r => r.name.length))
  for (const r of results) {
    const mark = r.ok ? '✓' : '✗'
    const color = r.ok ? '\x1b[32m' : '\x1b[31m'
    console.log(`  ${color}${mark}\x1b[0m  ${r.name.padEnd(width)}  ${r.detail}`)
  }

  const failed = results.filter(r => !r.ok)
  console.log('')
  if (failed.length) {
    console.log(`\x1b[31m${failed.length} of ${results.length} checks FAILED.\x1b[0m`)
    console.log('Fix these before nuking the library:')
    failed.forEach((f, i) => console.log(`  ${i + 1}. ${f.name}: ${f.detail}`))
  } else {
    console.log(`\x1b[32mall ${results.length} checks passed. Safe to nuke + run 0→1.\x1b[0m`)
  }
  await prisma.$disconnect()
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => { console.error('preflight crashed:', e); process.exit(2) })
