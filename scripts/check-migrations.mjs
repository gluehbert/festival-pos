#!/usr/bin/env node
// Guards the database migrations (run in CI, needs git history of BASE_REF):
//  1. The schema in server/db/schema*.ts and the migrations agree: no
//     forgotten `pnpm db:generate`, and drizzle-kit's own consistency check.
//  2. Migrations that already exist on BASE_REF (default origin/main) are
//     unchanged: production has run them, editing them changes nothing there.
//  3. New migrations that can lose data (DROP TABLE/COLUMN/TYPE, TRUNCATE,
//     DELETE FROM, RENAME) say why in a line `-- allowed: <reason>`.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import process from 'node:process'

const DIR = 'server/db/migrations'
const BASE = process.env.BASE_REF ?? 'origin/main'
const RISKY = /\bDROP\s+(TABLE|COLUMN|TYPE|SCHEMA)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bRENAME\b/gi
const ALLOWED = /^--\s*allowed:\s*\S/m

const errors = []
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { encoding: 'utf8', env: { ...process.env, ...env } })

// 1. Schema and migrations agree. drizzle-kit needs a URL in its config but
// does not connect for generate/check.
const kitEnv = { DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://unused@localhost:1/unused' }
run('pnpm', ['exec', 'drizzle-kit', 'check'], kitEnv)
const JOURNAL = `${DIR}/meta/_journal.json`
const listDir = () => [...readdirSync(DIR), ...readdirSync(`${DIR}/meta`).map((f) => `meta/${f}`)]
const before = new Set(listDir())
const journalBefore = readFileSync(JOURNAL, 'utf8')
run('pnpm', ['exec', 'drizzle-kit', 'generate'], kitEnv)
const added = listDir().filter((f) => !before.has(f))
if (added.length) {
  errors.push(`The schema changed without a migration. Run \`pnpm db:generate\` and commit the result (would add ${added.join(', ')}).`)
  for (const f of added) rmSync(`${DIR}/${f}`)
  writeFileSync(JOURNAL, journalBefore)
}

// 2. Published migrations unchanged.
let baseFiles
try {
  baseFiles = run('git', ['ls-tree', '-r', '--name-only', BASE, '--', DIR]).split('\n').filter(Boolean)
}
catch {
  console.error(`check-migrations: cannot read ${BASE}; fetch it first (git fetch origin main)`)
  process.exit(1)
}
for (const file of baseFiles) {
  if (file.endsWith('_journal.json')) continue
  let now
  try { now = readFileSync(file, 'utf8') }
  catch { errors.push(`${file} was deleted; migrations on ${BASE} must stay.`); continue }
  if (now !== run('git', ['show', `${BASE}:${file}`])) {
    errors.push(`${file} differs from ${BASE}. Never edit a published migration; add a new one.`)
  }
}
const journal = (text) => JSON.parse(text).entries
const baseJournal = journal(run('git', ['show', `${BASE}:${DIR}/meta/_journal.json`]))
const headJournal = journal(readFileSync(`${DIR}/meta/_journal.json`, 'utf8'))
baseJournal.forEach((entry, i) => {
  if (JSON.stringify(entry) !== JSON.stringify(headJournal[i])) {
    errors.push(`meta/_journal.json entry ${i} (${entry.tag}) changed or moved; only append new entries.`)
  }
})

// 3. Risky statements in new migrations need a reason.
const baseSet = new Set(baseFiles)
for (const name of readdirSync(DIR).filter((f) => f.endsWith('.sql'))) {
  const file = `${DIR}/${name}`
  if (baseSet.has(file)) continue
  const sql = readFileSync(file, 'utf8')
  const hits = [...new Set((sql.match(RISKY) ?? []).map((s) => s.toUpperCase().replace(/\s+/g, ' ')))]
  if (hits.length && !ALLOWED.test(sql)) {
    errors.push(`${file} contains ${hits.join(', ')}. Can this lose data the running version still uses? `
      + 'If it is deliberate, add a line `-- allowed: <reason>` (see AGENTS.md).')
  }
}

if (errors.length) {
  console.error(`check-migrations: ${errors.length} problem(s)\n- ${errors.join('\n- ')}`)
  process.exit(1)
}
console.log(`check-migrations: ok (${baseFiles.length} published files unchanged, compared with ${BASE})`)
