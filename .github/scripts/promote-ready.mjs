// Moves issues on the org project board from Backlog to Ready when they can be picked up,
// and moves Ready issues back to Backlog when they become blocked.
// Run by .github/workflows/promote-ready.yml. Needs PROJECT_TOKEN with write access to the project.
//
// An issue is ready when it is open, in Backlog, labelled READY_LABEL, not labelled with any
// SKIP_LABELS, and has no open blocked-by issues. Ready is for development work only: no-code
// tasks (writing, research) are tracked in their own board view.

const {
  PROJECT_TOKEN,
  GITHUB_REPOSITORY, // owner/repo, set by Actions
  PROJECT_OWNER = 'Turing-Council',
  PROJECT_NUMBER = '6',
  STATUS_FIELD = 'Status',
  BACKLOG = 'backlog',
  READY = 'ready',
  READY_LABEL = 'priority: P1',
  SKIP_LABELS = 'epic,open question,no code',
  MAX_READY = '', // empty = no limit
  DRY_RUN = 'false',
} = process.env

if (!PROJECT_TOKEN) {
  console.error('PROJECT_TOKEN is not set. Add it as a repository secret.')
  process.exit(1)
}

const dryRun = DRY_RUN === 'true'
const maxReady = MAX_READY ? Number(MAX_READY) : Infinity
const skipLabels = SKIP_LABELS.split(',').map((l) => l.trim().toLowerCase())
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

async function graphql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${PROJECT_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  })
  const json = await res.json()
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json))
  return json.data
}

async function rest(path) {
  const res = await fetch(`https://api.github.com/${path}`, {
    headers: {
      Authorization: `Bearer ${PROJECT_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })
  if (!res.ok) throw new Error(`${res.status} ${path}: ${await res.text()}`)
  return res.json()
}

const ITEMS_QUERY = `
  query ($owner: String!, $number: Int!, $field: String!, $after: String) {
    organization(login: $owner) {
      projectV2(number: $number) {
        id
        field(name: $field) {
          ... on ProjectV2SingleSelectField { id options { id name } }
        }
        items(first: 100, after: $after) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            status: fieldValueByName(name: $field) {
              ... on ProjectV2ItemFieldSingleSelectValue { name }
            }
            content {
              ... on Issue {
                number
                state
                repository { nameWithOwner }
                labels(first: 50) { nodes { name } }
              }
            }
          }
        }
      }
    }
  }`

async function loadProject() {
  let after = null
  let project
  const items = []
  do {
    const data = await graphql(ITEMS_QUERY, {
      owner: PROJECT_OWNER,
      number: Number(PROJECT_NUMBER),
      field: STATUS_FIELD,
      after,
    })
    project = data.organization.projectV2
    items.push(...project.items.nodes)
    after = project.items.pageInfo.hasNextPage ? project.items.pageInfo.endCursor : null
  } while (after)
  return { project, items }
}

async function openBlockers(number) {
  const issue = await rest(`repos/${GITHUB_REPOSITORY}/issues/${number}`)
  return issue.issue_dependencies_summary?.blocked_by ?? 0
}

async function setStatus(project, itemId, optionId) {
  await graphql(
    `mutation ($project: ID!, $item: ID!, $field: ID!, $option: String!) {
      updateProjectV2ItemFieldValue(input: {
        projectId: $project, itemId: $item, fieldId: $field,
        value: { singleSelectOptionId: $option }
      }) { projectV2Item { id } }
    }`,
    { project: project.id, item: itemId, field: project.field.id, option: optionId },
  )
}

const { project, items } = await loadProject()
const option = (name) => {
  const found = project.field?.options.find((o) => same(o.name, name))
  if (!found) throw new Error(`No "${name}" option in the ${STATUS_FIELD} field`)
  return found
}
const backlog = option(BACKLOG)
const ready = option(READY)

// Only open issues from this repository.
const issues = items
  .filter((i) => i.content?.number && i.content.state === 'OPEN')
  .filter((i) => i.content.repository.nameWithOwner === GITHUB_REPOSITORY)
const labelsOf = (i) => i.content.labels.nodes.map((l) => l.name.toLowerCase())
const inStatus = (i, o) => i.status?.name && same(i.status.name, o.name)

// 1. Ready issues that got a skip label or became blocked go back to Backlog.
let readyCount = 0
for (const item of issues.filter((i) => inStatus(i, ready))) {
  const skip = labelsOf(item).find((l) => skipLabels.includes(l))
  if (skip) {
    console.log(`#${item.content.number}: labelled "${skip}" -> Backlog`)
    if (!dryRun) await setStatus(project, item.id, backlog.id)
    continue
  }
  const blockers = await openBlockers(item.content.number)
  if (blockers > 0) {
    console.log(`#${item.content.number}: blocked by ${blockers} open issue(s) -> Backlog`)
    if (!dryRun) await setStatus(project, item.id, backlog.id)
  } else {
    readyCount++
  }
}

// 2. Promote Backlog issues, oldest first (until Ready is full, if MAX_READY is set).
const candidates = issues
  .filter((i) => inStatus(i, backlog))
  .filter((i) => labelsOf(i).includes(READY_LABEL.toLowerCase()))
  .filter((i) => !labelsOf(i).some((l) => skipLabels.includes(l)))
  .sort((a, b) => a.content.number - b.content.number)

for (const item of candidates) {
  if (readyCount >= maxReady) {
    console.log(`Ready has ${readyCount} issues (max ${maxReady}); stopping.`)
    break
  }
  if ((await openBlockers(item.content.number)) > 0) continue
  console.log(`#${item.content.number}: unblocked -> Ready`)
  if (!dryRun) await setStatus(project, item.id, ready.id)
  readyCount++
}

console.log(`${dryRun ? '[dry run] ' : ''}Done. Ready now has ${readyCount} issue(s).`)
