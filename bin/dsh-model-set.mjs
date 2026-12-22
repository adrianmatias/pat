#!/usr/bin/env node
/**
 * pat's DSH projection: one portable role file (`routes/dsh.json`) and the three things a harness
 * needs from it — validate that every route exists, emit the allow-list the harness enforces, and
 * audit the dispatch record for calls that did not root in the harness.
 *
 * No dependencies; reads the local pi-ai catalog from the installed DSH, the profile patch for
 * hand-declared routes, and `$DSH_HOME/sessions` for the audit.
 *
 *   node bin/dsh-model-set.mjs check
 *   node bin/dsh-model-set.mjs emit
 *   node bin/dsh-model-set.mjs audit [--date YYYY-MM-DD | --since YYYY-MM-DD] [--json]
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const routesPath = resolve(here, '..', 'routes', 'dsh.json')
const routes = JSON.parse(readFileSync(routesPath, 'utf8'))
const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
const patchPath = join(dshHome, 'profiles', 'web', 'cordis.patch.yml')

/** LLM harness binaries that must never appear in a DSH bash call. A harness call is matched only
 * at a command start or after a separator/prefix, so reading about one (`grep 'pi -p ...'`) is not
 * mistaken for making one. */
const HARNESS = (() => {
  const prefix = String.raw`(?:(?:timeout\s+\d+|sudo|env\s+\S+|xargs|command|exec|nohup|bash\s+-l?c|sh\s+-c|zsh\s+-l?c)\s+["']?)*`
  const lead = String.raw`(?:^|&&|\|\||[;&|(])\s*` + prefix
  const bin = (name) => String.raw`(?:[\w.~/+-]*/)?` + name + String.raw`\s+(?:`
  const entries = [
    ['pi', /-p\b|--print\b|--provider\b|--model\b|--no-session\b|["']/.source],
    ['claude', /-p\b|--print\b|--model\b|--provider\b|["']/.source],
    ['codex', /-p\b|exec\b|--model\b|["']/.source],
    ['gemini', /-p\b|--model\b|["']/.source],
    ['aider', /\s|--model\b|["']/.source],
    ['ollama', /run\b/.source],
    ['llm', /-m\b|--model\b|["']/.source],
  ]
  return entries.map(([name, flags]) => [name, new RegExp(lead + bin(name) + `(?:${flags})` + ')')])
})()

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })

function catalogDir() {
  if (process.env.DSH_PI_AI_DATA) return process.env.DSH_PI_AI_DATA
  const real = sh('realpath', [sh('which', ['dsh']).trim()]).trim()
  return join(resolve(dirname(real), '..', '..', '..'), '@earendil-works', 'pi-ai', 'dist', 'providers', 'data')
}

function catalogModels(provider) {
  const file = join(catalogDir(), `${provider}.json`)
  if (!existsSync(file)) return undefined
  const doc = JSON.parse(readFileSync(file, 'utf8'))
  const ids = new Set()
  for (const api of Object.values(doc)) {
    for (const model of Object.values(api ?? {})) {
      if (model && typeof model === 'object' && typeof model.id === 'string') ids.add(model.id)
    }
  }
  return ids
}

function declaredInPatch(provider) {
  if (!existsSync(patchPath)) return false
  return new RegExp(`^\\s{2,}${provider.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:\\s*$`, 'm').test(
    readFileSync(patchPath, 'utf8'),
  )
}

/** @returns {{ok: boolean, detail: string}} availability of one route in this DSH install. */
function availability(route) {
  if (route.status) return { ok: false, detail: route.status }
  if (route.source === 'dsh-llm-deepseek') return { ok: true, detail: 'dsh-llm-deepseek route' }
  if (route.declared === 'patch') {
    return declaredInPatch(route.provider)
      ? { ok: true, detail: 'declared in the profile patch' }
      : { ok: false, detail: 'missing from the profile patch' }
  }
  const ids = catalogModels(route.provider)
  if (!ids) return { ok: false, detail: `no pi-ai catalog for provider "${route.provider}"` }
  return ids.has(route.model)
    ? { ok: true, detail: 'pi-ai catalog' }
    : { ok: false, detail: 'the installed catalog does not describe this id' }
}

/** Every dispatchable route, deduplicated, in role order. */
function allowedRoutes() {
  const out = []
  const seen = new Set()
  for (const role of Object.keys(routes.roles)) {
    for (const route of routes.roles[role]) {
      if (route.status) continue
      const key = `${route.provider}\0${route.model}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(route)
    }
  }
  return out
}

/** The `allowedModels` list already installed in the profile patch, when one is. */
function installedAllowList() {
  if (!existsSync(patchPath)) return undefined
  const lines = readFileSync(patchPath, 'utf8').split('\n')
  const start = lines.findIndex((line) => /^\s*allowedModels:\s*$/.test(line))
  if (start === -1) return undefined
  const out = []
  let current
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '') continue
    if (!/^\s{6,}\S/.test(line)) break
    const provider = line.match(/^\s*-\s*provider:\s*(\S+)/)
    const model = line.match(/^\s*model:\s*(\S+)/)
    if (provider) {
      current = { provider: provider[1] }
      out.push(current)
    } else if (model && current) {
      current.model = model[1]
    }
  }
  return out.filter((route) => route.provider && route.model)
}

function check() {
  let failed = 0
  const rows = []
  for (const role of Object.keys(routes.roles)) {
    for (const route of routes.roles[role]) {
      const state = availability(route)
      if (!state.ok && !route.status) failed += 1
      rows.push([role, `${route.provider}/${route.model}`, state.ok ? 'ok' : 'GAP', state.detail])
    }
  }
  const width = (index) => Math.max(...rows.map((row) => row[index].length), 4)
  const widths = [width(0), width(1), 3]
  for (const row of rows) {
    console.log(
      `${row[0].padEnd(widths[0])}  ${row[1].padEnd(widths[1])}  ${row[2].padEnd(3)}  ${row[3]}`,
    )
  }

  const installed = installedAllowList()
  const expected = allowedRoutes()
  const missing = installed === undefined
  if (missing) {
    console.log('\nallow-list: not installed in the profile patch (a delegation can pick any route)')
  } else {
    const installedKeys = new Set(installed.map((route) => `${route.provider}/${route.model}`))
    const expectedKeys = new Set(expected.map((route) => `${route.provider}/${route.model}`))
    const absent = [...expectedKeys].filter((key) => !installedKeys.has(key))
    const extra = [...installedKeys].filter((key) => !expectedKeys.has(key))
    if (absent.length || extra.length) {
      failed += 1
      console.log('\nallow-list drift:')
      for (const key of absent) console.log(`  missing from patch: ${key}`)
      for (const key of extra) console.log(`  not in routes/dsh.json: ${key}`)
    } else {
      console.log(`\nallow-list: ${installedKeys.size} routes installed and in sync`)
    }
  }

  const gaps = rows.filter((row) => row[2] === 'GAP')
  console.log(
    gaps.length
      ? `\n${gaps.length} known gap(s) — routes with a status are skipped by emit`
      : '\nno known gaps',
  )
  return failed === 0 ? 0 : 1
}

function emit() {
  const lines = ['    allowedModels:']
  for (const route of allowedRoutes()) {
    lines.push(`      - provider: ${route.provider}`, `        model: ${route.model}`)
  }
  console.log(lines.join('\n'))
  return 0
}

function localDay(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).getTime()
}

function projectOf(sessionFile) {
  const dir = dirname(dirname(sessionFile))
  const name = dir.split('/').pop()
  return `/${name.replace(/^--|--$/g, '').replace(/--/g, '/')}`
}

function grouped(items, keyOf) {
  const counts = new Map()
  for (const item of items) {
    const key = keyOf(item)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => `${String(count).padStart(4)}x  ${key.split('\0').join('  ')}`)
}

function audit(argv) {
  const dateFlag = argv.indexOf('--date')
  const sinceFlag = argv.indexOf('--since')
  const now = new Date()
  const day = (value) =>
    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  const date = dateFlag >= 0 ? argv[dateFlag + 1] : sinceFlag >= 0 ? undefined : day(now)
  const since = sinceFlag >= 0 ? argv[sinceFlag + 1] : undefined
  const start = date ? localDay(date) : localDay(since)
  const end = date ? localDay(date) + 24 * 3600 * 1000 : Infinity
  if (!start) {
    console.error('audit: need --date YYYY-MM-DD or --since YYYY-MM-DD')
    return 2
  }

  const allowed = new Set(allowedRoutes().map((route) => `${route.provider}/${route.model}`))
  const sessionsRoot = join(dshHome, 'sessions')
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.jsonl.zstd')) files.push(full)
    }
  }
  walk(sessionsRoot)

  const dispatches = new Map()
  const outOfSet = []
  const escapes = []
  let sessions = 0
  let records = 0

  for (const file of files) {
    let text
    try {
      text = sh('zstd', ['-dc', file])
    } catch {
      continue
    }
    let touched = 0
    for (const line of text.split('\n')) {
      if (!line) continue
      let record
      try {
        record = JSON.parse(line)
      } catch {
        continue
      }
      const time = record.time ?? record.createdAt ?? 0
      if (time < start || time >= end) continue
      touched += 1
      records += 1
      const data = record.data ?? {}

      const note = (provider, model) => {
        const key = `${provider}/${model}`
        dispatches.set(key, (dispatches.get(key) ?? 0) + 1)
        if (!allowed.has(key)) outOfSet.push({ project: projectOf(file), file, key })
      }

      if (record.type === 'model/selection' && data.provider && data.model) {
        note(data.provider, data.model)
      }
      if (record.type === 'assistant/message') {
        const source = data.message?.source
        if (source?.kind === 'model' && source.provider && source.model) note(source.provider, source.model)
      }
      if (record.type === 'tool/call' && data.name === 'bash' && typeof data.arguments === 'string') {
        let args
        try {
          args = JSON.parse(data.arguments)
        } catch {
          args = undefined
        }
        const command = args?.command
        if (typeof command === 'string') {
          for (const [name, pattern] of HARNESS) {
            if (pattern.test(command)) {
              escapes.push({ project: projectOf(file), file, name, command: command.slice(0, 200) })
            }
          }
        }
      }
    }
    if (touched) sessions += 1
  }

  const label = date ?? `since ${since}`
  console.log(`DSH model set · ${label} · ${sessions} session(s), ${records} record(s)`)
  console.log(
    `\ndispatches\n${[...dispatches.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => `  ${String(count).padStart(6)}  ${key}`)
      .join('\n')}`,
  )

  if (outOfSet.length) {
    console.log('\nOUT-OF-SET dispatches')
    for (const line of grouped(outOfSet, (item) => `${item.project}\0${item.file}\0${item.key}`)) {
      console.log(`  ${line}`)
    }
  }
  if (escapes.length) {
    console.log('\nNON-DSH LLM calls (bash tool)')
    for (const line of grouped(escapes, (item) => `${item.project}\0${item.name}\0${item.command.replace(/\s+/g, ' ').trim()}`)) {
      console.log(`  ${line}`)
    }
  }
  const violations = outOfSet.length + escapes.length
  console.log(violations ? `\nFAIL — ${violations} violation(s)` : '\nPASS — every model call rooted in DSH')
  return violations ? 1 : 0
}

const [command, ...rest] = process.argv.slice(2)
const commands = { check, emit, audit: () => audit(rest) }
if (!commands[command]) {
  console.error('usage: node bin/dsh-model-set.mjs check|emit|audit [--date YYYY-MM-DD | --since YYYY-MM-DD]')
  process.exit(2)
}
process.exit(commands[command]())
