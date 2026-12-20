import { afterEach, expect, it, vi } from "vitest"
import config from "../.changeset/config.json" with { type: "json" }

const commit = "a".repeat(40)
const commitLink = `[\`aaaaaaa\`](https://github.com/example/project/commit/${commit})`
const change = { commit, summary: "Fix imports.\n\nMore details." }

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function generator(token) {
  vi.stubEnv("GITHUB_TOKEN", token)
  vi.stubEnv("GITHUB_REPOSITORY", "example/project")
  return (await import("../.github/scripts/changelog.mjs")).default
}

it("credits distinct contributors from the merged PR and shares lookups", async () => {
  const changelog = await generator("test")
  const contribution = (parents, ...logins) => ({
    commit: {
      parents: { totalCount: parents },
      authors: { pageInfo: {}, nodes: logins.map((login) => ({ user: { login } })) },
    },
  })
  const pull = {
    number: 42,
    merged: true,
    baseRefName: config.baseBranch,
    commits: {
      pageInfo: {},
      nodes: [
        contribution(1, "alice", "bob", "ci[bot]"),
        contribution(1, "alice", "copilot"),
        contribution(2, "merger"),
      ],
    },
  }
  const source = { associatedPullRequests: { pageInfo: {}, nodes: [pull] } }
  const fetch = vi.fn(async () =>
    Response.json({ data: { repository: { [`c${commit}`]: source } } }),
  )
  vi.stubGlobal("fetch", fetch)
  const [line] = await Promise.all([
    changelog.getReleaseLine(change),
    changelog.getReleaseLine(change),
  ])
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(line).toBe(
    "- Fix imports. ([#42](https://github.com/example/project/pull/42) by [@alice](https://github.com/alice) & [@bob](https://github.com/bob))\n\n  More details.",
  )
})

it("links the commit without calling GitHub when no token is available", async () => {
  const changelog = await generator(undefined)
  const fetch = vi.fn()
  vi.stubGlobal("fetch", fetch)
  expect(await changelog.getReleaseLine(change)).toContain(commitLink)
  expect(fetch).not.toHaveBeenCalled()
  expect(await changelog.getReleaseLine({ summary: "Local change" })).toBe("- Local change")
})

it("falls back to the commit when multiple merged PRs match", async () => {
  const changelog = await generator("test")
  const nodes = [1, 2].map((number) => ({ number, merged: true, baseRefName: config.baseBranch }))
  const source = { associatedPullRequests: { pageInfo: {}, nodes } }
  vi.stubGlobal("fetch", async () =>
    Response.json({ data: { repository: { [`c${commit}`]: source } } }),
  )
  expect(await changelog.getReleaseLine(change)).toContain(commitLink)
})

it("keeps the release line when GitHub is unavailable", async () => {
  const changelog = await generator("test")
  vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }))
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {})
  expect(await changelog.getReleaseLine(change)).toContain(`- Fix imports. (${commitLink})`)
  expect(warning).toHaveBeenCalledOnce()
})
