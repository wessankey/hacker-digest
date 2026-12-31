# Hacker Digest

Hacker Digest shows the current best stories on [Hacker News](https://news.ycombinator.com/best) and, when you open one, uses an LLM to summarize its discussion: a short summary, the overall sentiment, and key insights. Summaries are stored in Postgres, so each story is only summarized once.

Built with Next.js 16, React 19, Tailwind CSS 4, the AI SDK (through Vercel AI Gateway) and Neon Postgres with Drizzle ORM. Deployed on Vercel.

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

Set `ENVIRONMENT=development` to run in **mock mode**, which uses fixture data in `src/mock/` for stories and summaries and makes no LLM calls. It needs no database or other credentials.

## Database

Summaries live in [Neon](https://neon.tech) Postgres, installed through the Vercel Marketplace. The project uses two separate databases:

| Database | Vercel environments  |
| -------- | -------------------- |
| First    | Production only      |
| Second   | Preview, Development |

This separation is what keeps preview deployments and local runs away from production data, so never connect one database to both groups. Both provide `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct, used for migrations).

The schema is in `src/api/services/storage/schema.ts`. To change it, edit that file, run `bun run db:generate` (no database needed) and commit the SQL it writes to `drizzle/`.

Vercel builds with `bun run build:vercel` (set in `vercel.json`), which applies pending migrations before `next build`. A failed migration stops the deployment. All previews share one database, so a migration on one branch affects the others. A migration older than one already applied (branches deployed or merged out of order) would be skipped, so that fails the deployment too, naming the migration to regenerate. To apply migrations to your development database yourself, run `bun run db:migrate`.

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
| `bun run db:generate`  | Generate a migration             |
| `bun run db:migrate`   | Apply pending migrations         |
| `bun run build:vercel` | Migrate, then build (on Vercel)  |

## Deployment

Pushes to `main` deploy to production on Vercel. Pull requests get preview deployments. GitHub Actions runs lint, format, type check, tests and build on every PR. Renovate opens weekly dependency update PRs.

## Working with AI agents

Agent instructions live in [`AGENTS.md`](AGENTS.md). `CLAUDE.md` imports it.
