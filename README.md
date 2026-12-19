# Hacker Digest

Hacker Digest shows the current best stories on [Hacker News](https://news.ycombinator.com/best) and, when you open one, uses an LLM to summarize its comment thread: a short summary, the overall sentiment, and key insights. Summaries are cached in Firestore, so each story is only summarized once.

Built with Next.js 16, React 19, Tailwind CSS 4 and the AI SDK (through Vercel AI Gateway). Deployed on Vercel.

## Prerequisites

- [Bun](https://bun.sh) (package manager)
- Node.js 26 (see `.nvmrc`)

## Setup

```bash
bun install
cp .env.example .env.local   # then fill in values
```

If you have access to the Vercel project, pull the real environment variables instead:

```bash
vercel env pull .env.local
```

## Development

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000).

Set `ENVIRONMENT=development` to run in **mock mode**, which uses fixture data in `src/mock/` for stories and summaries and makes no LLM calls. The Firebase variables still need to be set in mock mode.

## Scripts

| Script                 | What it does                     |
| ---------------------- | -------------------------------- |
| `bun run dev`          | Start the dev server             |
| `bun run build`        | Production build                 |
| `bun run start`        | Serve the production build       |
| `bun run lint`         | ESLint                           |
| `bun run format`       | Format with Prettier             |
| `bun run format:check` | Check formatting                 |
| `bun run typecheck`    | TypeScript type check            |
| `bun run test`         | Run tests with Bun's test runner |

## Deployment

Pushes to `main` deploy to production on Vercel. Pull requests get preview deployments. GitHub Actions runs lint, format, type check, tests and build on every PR. Renovate opens weekly dependency update PRs.

## Working with AI agents

Agent instructions live in [`AGENTS.md`](AGENTS.md). `CLAUDE.md` imports it.
