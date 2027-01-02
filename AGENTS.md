# AGENTS.md

Hacker Digest is a Next.js app that lists the current best Hacker News stories and, on demand, uses an LLM to summarize each story's discussion (summary, sentiment, key insights and named disagreement sides with comment references, a paraphrase of each referenced comment). Summaries are stored in Postgres.

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4
- AI SDK 7 via Vercel AI Gateway (model set in `src/api/services/summary/model.ts`)
- Neon Postgres through Drizzle ORM and `@neondatabase/serverless` (server only); tests use PGlite
- Bun is the package manager. Node 26 is the runtime (`.nvmrc`, `engines`), locally and on Vercel.

## Layout

- `src/app/`: routes, layout, client components (`components/`)
- `src/api/commentSummary.ts`: server action that the UI calls for a summary
- `src/api/requestCommentSummary.ts`: validates the story ID, then returns the saved summary, refreshes it, generates one, or gives the reason it can't; `commentSummary.ts` should export only the action
- `src/api/services/hackernews/`: HN API provider and mock provider
- `src/api/services/summary/`: LLM summary service, eligibility and outdated rules (`rules.ts`), model, prompt (Handlebars), Zod schema, comment reference filter, mock service
- `src/api/services/storage/`: table definitions, Postgres read/write for summaries, the claims that stop two requests generating the same summary, and a mock store
- `src/api/services/cache/`: old Firestore code, no longer imported (WES-49 removes it)
- `drizzle/`: generated migrations, committed; `scripts/migrate.ts` applies them
- `src/mock/`: fixture data for mock mode
- `src/test/`: helpers shared by tests

## Commands

Use Bun for everything. Never use npm, yarn or pnpm, and never create `package-lock.json`.

| Task                 | Command                                                            |
| -------------------- | ------------------------------------------------------------------ |
| Install              | `bun install`                                                      |
| Dev server           | `bun run dev`                                                      |
| Build                | `bun run build`                                                    |
| Lint                 | `bun run lint`                                                     |
| Format               | `bun run format` (check only: `bun run format:check`)              |
| Type check           | `bun run typecheck`                                                |
| Test                 | `bun run test` (Bun's test runner, `*.test.ts` next to the source) |
| Generate a migration | `bun run db:generate` (no database needed)                         |
| Apply migrations     | `bun run db:migrate`                                               |
| Vercel build         | `bun run build:vercel` (set in `vercel.json`)                      |

Before handing work back, run lint, format:check, typecheck, test and build. CI (`.github/workflows/ci.yml`) runs the same.

## Environment

See `.env.example`. Real values come from Vercel: `vercel env pull .env.local`.

- `ENVIRONMENT=development` turns on mock mode: mock HN data and mock summaries, no LLM calls, nothing saved.
- The database connects on the first query, so mock mode, tests and `bun run build` need no credentials. Keep it that way.
- Production has its own database; Preview and Development share another.
- On Vercel the AI Gateway authenticates with OIDC. Locally, set `AI_GATEWAY_API_KEY`.

## Conventions

- Each database query is its own HTTP request in production, so transactions and locks can't span queries. Anything that must be atomic goes in one statement.
- A request must finish within the page's `maxDuration` (300 s), background refreshes included. `ITEM_TIMEOUT_MS`, `DISCUSSION_TIMEOUT_MS`, `GENERATION_TIMEOUT_MS`, `WAIT_TIMEOUT_MS` and `CLAIM_SECONDS` are set around it: change them together.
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
