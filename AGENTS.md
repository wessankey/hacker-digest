# AGENTS.md

Hacker Digest is a Next.js app that lists the current best Hacker News stories and, on demand, uses an LLM to summarize each story's comment thread (summary, sentiment, key insights). Summaries are cached in Firestore.

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4
- AI SDK 7 via Vercel AI Gateway (model `openai/gpt-4o-mini`)
- Firestore through `firebase-admin` (server only)
- Bun is the package manager. Node 26 is the runtime (`.nvmrc`, `engines`), locally and on Vercel.

## Layout

- `src/app/`: routes, layout, client components (`components/`)
- `src/api/commentSummary.ts`: server action that the UI calls for a summary
- `src/api/requestCommentSummary.ts`: validates the story ID and produces the summary; `commentSummary.ts` should export only the action
- `src/api/services/hackernews/`: HN API provider and mock provider
- `src/api/services/summary/`: LLM summary service, prompt (Handlebars), Zod schema, mock service
- `src/api/services/cache/`: Firestore read/write for summaries
- `src/mock/`: fixture data for mock mode

## Commands

Use Bun for everything. Never use npm, yarn or pnpm, and never create `package-lock.json`.

| Task       | Command                                                            |
| ---------- | ------------------------------------------------------------------ |
| Install    | `bun install`                                                      |
| Dev server | `bun run dev`                                                      |
| Build      | `bun run build`                                                    |
| Lint       | `bun run lint`                                                     |
| Format     | `bun run format` (check only: `bun run format:check`)              |
| Type check | `bun run typecheck`                                                |
| Test       | `bun run test` (Bun's test runner, `*.test.ts` next to the source) |

Before handing work back, run lint, format:check, typecheck, test and build. CI (`.github/workflows/ci.yml`) runs the same.

## Environment

See `.env.example`. Real values come from Vercel: `vercel env pull .env.local`.

- `ENVIRONMENT=development` turns on mock mode: mock HN data and mock summaries, no LLM calls.
- The Firestore module initializes on import, so the `FIREBASE_*` variables must be set even in mock mode, or opening a summary fails.
- On Vercel the AI Gateway authenticates with OIDC. Locally, set `AI_GATEWAY_API_KEY`.

## Conventions

- Pass AI SDK models as AI Gateway strings (`"provider/model"`). Don't add provider packages such as `@ai-sdk/openai`.
- Don't change the model, prompt or summary schema unless the task explicitly asks for it. They define the app's output.
- Read the bundled docs before writing framework code: `node_modules/next/dist/docs/` for Next.js and `node_modules/ai/docs/` for the AI SDK. Both changed a lot from older versions.
- Prettier formats everything (default config). A Claude Code hook formats files after each edit.
- Dependency updates arrive through Renovate PRs (`renovate.json`).

## Agent skills

### Issue tracker

Issues are tracked in Linear (team Personal, project Hacker Digest) via the Linear MCP tools. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
