// Labels a PR by the risk areas it touches (.github/risk-areas.json) and keeps
// one comment up to date that says which files a human should read and which
// ones the tests cover. Runs from the base branch (pull_request_target), so a
// PR cannot weaken the rules that judge it.
const { readFileSync } = require('node:fs')

const MARKER = '<!-- risk-review -->'
// Added lines in tests that switch tests off.
const WEAKENED = /^\+.*\b(?:it|test|describe)\.(?:skip|only|todo|fixme)\b|^\+.*\b(?:skipIf|runIf)\(/m

function toRegex(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*')
  return new RegExp(`^${escaped}$`)
}

function line(f) {
  const what = f.status === 'removed' ? ' (gelöscht)' : f.status === 'added' ? ' (neu)' : ''
  return `- \`${f.filename}\` +${f.additions} −${f.deletions}${what}`
}

module.exports = async ({ github, context }) => {
  const { areas } = JSON.parse(readFileSync('.github/risk-areas.json', 'utf8'))
  const pr = context.payload.pull_request
  const repo = { owner: context.repo.owner, repo: context.repo.repo }
  const files = await github.paginate(github.rest.pulls.listFiles, { ...repo, pull_number: pr.number, per_page: 100 })

  const matchers = areas.map((a) => ({ ...a, res: a.paths.map(toRegex) }))
  const hits = matchers.map((a) => ({ ...a, files: files.filter((f) => a.res.some((r) => r.test(f.filename))) }))
  const risky = hits.filter((a) => a.files.length)
  const flagged = new Set(risky.flatMap((a) => a.files.map((f) => f.filename)))
  const weakened = files.filter((f) => f.filename.startsWith('tests/')
    && (f.status === 'removed' || WEAKENED.test(f.patch ?? '')))
  for (const f of weakened) flagged.add(f.filename)
  const rest = files.filter((f) => !flagged.has(f.filename))

  // Labels: set the ones that apply, take off risk labels that no longer do.
  const want = risky.map((a) => a.label)
  if (weakened.length) want.push('Risiko: Tests')
  const current = pr.labels.map((l) => l.name)
  for (const a of [...areas, { label: 'Risiko: Tests', color: 'fbca04' }]) {
    if (want.includes(a.label) && !current.includes(a.label)) {
      await github.rest.issues.createLabel({ ...repo, name: a.label, color: a.color }).catch(() => {})
      await github.rest.issues.addLabels({ ...repo, issue_number: pr.number, labels: [a.label] })
    }
    if (!want.includes(a.label) && current.includes(a.label)) {
      await github.rest.issues.removeLabel({ ...repo, issue_number: pr.number, name: a.label }).catch(() => {})
    }
  }

  const parts = [MARKER, '## Risiko-Check']
  if (!risky.length && !weakened.length) {
    parts.push('**Kein Risiko-Bereich berührt.** Ist die CI grün, reicht Ausprobieren nach der Anleitung im PR; den Code musst du nicht lesen.')
  }
  else {
    parts.push(`**Bitte diese ${flagged.size} Datei(en) lesen**, bevor du mergst:`)
    for (const a of risky) parts.push(`\n### ${a.label}\n${a.why}\n${a.files.map(line).join('\n')}`)
    if (weakened.length) {
      parts.push(`\n### Risiko: Tests\nTests wurden gelöscht oder abgeschaltet (\`.skip\`, \`.only\`, \`skipIf\`). Prüfe, ob das wirklich gewollt ist.\n${weakened.map(line).join('\n')}`)
    }
  }
  if (rest.length) {
    parts.push(`\n<details><summary>${rest.length} weitere Datei(en) ohne Risiko-Bereich: durch CI abgesichert</summary>\n\n${rest.map(line).join('\n')}\n</details>`)
  }
  parts.push('\n<sub>Regeln: `.github/risk-areas.json`. Wird bei jedem Push aktualisiert.</sub>')
  const body = parts.join('\n')

  const comments = await github.paginate(github.rest.issues.listComments, { ...repo, issue_number: pr.number, per_page: 100 })
  const mine = comments.find((c) => c.body?.startsWith(MARKER))
  if (mine) await github.rest.issues.updateComment({ ...repo, comment_id: mine.id, body })
  else await github.rest.issues.createComment({ ...repo, issue_number: pr.number, body })
}
