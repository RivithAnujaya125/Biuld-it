/**
 * Pure export helpers for starter README.md and copyable GitHub Issues markdown.
 */

function safeStr(value, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function getMilestoneStatus(roadmap, idx, manualChecks = {}) {
  if (manualChecks && manualChecks[idx]) return 'Complete'
  const statuses = Array.isArray(roadmap?.verification?.milestone_statuses)
    ? roadmap.verification.milestone_statuses
    : []
  const found = statuses.find((s) => s?.milestone_index === idx) || statuses[idx]
  return safeStr(found?.status, 'Not Started')
}

export function buildStarterReadme(roadmap, { manualChecks = {}, notes = {} } = {}) {
  const title = safeStr(roadmap?.project_title, 'Untitled Project')
  const description = safeStr(roadmap?.description, 'Project scoped with build.it.')
  const tech = Array.isArray(roadmap?.tech_stack) ? roadmap.tech_stack.filter(Boolean) : []
  const milestones = Array.isArray(roadmap?.milestones) ? roadmap.milestones : []
  const timeframe = safeStr(roadmap?.timeframe_label)
  const verifiedRepo = safeStr(roadmap?.verification?.repo)

  const lines = [`# ${title}`, '', description]

  if (roadmap?.resume_bullet) {
    lines.push('', `> ${safeStr(roadmap.resume_bullet)}`)
  }

  if (timeframe || verifiedRepo) {
    lines.push('')
    const meta = []
    if (timeframe) meta.push(`**Target Timeframe:** ${timeframe}`)
    if (verifiedRepo) meta.push(`**Verified Repository:** \`${verifiedRepo}\``)
    lines.push(meta.join(' · '))
  }

  if (roadmap?.why_it_fits) {
    lines.push('', '## Why This Project', '', safeStr(roadmap.why_it_fits))
  }

  if (tech.length > 0) {
    lines.push('', '## Tech Stack', '', tech.map((t) => `- ${t}`).join('\n'))
  }

  if (milestones.length > 0) {
    const doneCount = milestones.filter(
      (_, idx) => getMilestoneStatus(roadmap, idx, manualChecks) === 'Complete'
    ).length
    lines.push('', `## Milestones (${doneCount}/${milestones.length} Complete)`, '')
    milestones.forEach((m, idx) => {
      const status = getMilestoneStatus(roadmap, idx, manualChecks)
      const checked = status === 'Complete' ? 'x' : ' '
      const time = safeStr(m?.estimated_time)
      const timeTag = time ? ` _(${time})_` : ''
      const note = safeStr(notes?.[idx])
      lines.push(`- [${checked}] **${safeStr(m?.title, `Milestone ${idx + 1}`)}**${timeTag}`)
      if (m?.description) {
        lines.push(`  ${safeStr(m.description)}`)
      }
      if (note) {
        lines.push(`  _Note:_ ${note}`)
      }
    })
  }

  lines.push(
    '',
    '## Getting Started',
    '',
    '```bash',
    '# Install dependencies',
    'npm install',
    '',
    '# Run locally',
    'npm run dev',
    '```',
    '',
    '---',
    '_Scoped and tracked with [build.it](https://github.com)_.',
    ''
  )

  return lines.join('\n')
}

export function buildGitHubIssuesMarkdown(roadmap) {
  const title = safeStr(roadmap?.project_title, 'Untitled Project')
  const tech = Array.isArray(roadmap?.tech_stack) ? roadmap.tech_stack.filter(Boolean) : []
  const milestones = Array.isArray(roadmap?.milestones) ? roadmap.milestones : []

  if (milestones.length === 0) {
    return `### ${title}\n\nNo milestones available yet.`
  }

  const sections = milestones.map((m, idx) => {
    const mTitle = safeStr(m?.title, `Milestone ${idx + 1}`)
    const mDesc = safeStr(m?.description, 'Implement this milestone.')
    const time = safeStr(m?.estimated_time, 'TBD')
    const labels = ['milestone', `phase-${idx + 1}`]
    return [
      `## Issue ${idx + 1}: ${mTitle}`,
      `**Labels:** \`${labels.join('`, `')}\``,
      `**Estimate:** ${time}`,
      '',
      '### Scope',
      mDesc,
      '',
      '### Acceptance Criteria',
      '- [ ] Core implementation merged on default branch',
      '- [ ] Edge cases and error states handled',
      '- [ ] Documentation/README updated',
      tech.length > 0 ? `\n**Stack Context:** ${tech.join(', ')}` : '',
    ]
      .filter((line, i, arr) => line !== '' || arr[i - 1] !== '')
      .join('\n')
  })

  return `# GitHub Issues — ${title}\n\n${sections.join('\n\n---\n\n')}\n`
}
