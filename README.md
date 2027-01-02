# Hacker Digest

Hacker Digest shows the current best stories on [Hacker News](https://news.ycombinator.com/best) and, when you open one, uses an LLM to summarize its discussion: a short summary, key insights that link to the comments behind them, and the disagreements with what each side argues. Each summary also holds the discussion's sentiment, a name and comment references for each side, and a one-line paraphrase of each referenced comment, which the interface doesn't show yet. Summaries are stored in Postgres, so each story is only summarized once. Each summary is saved with the model that wrote it, its token use and its cost. A summary saved in an earlier format can no longer be opened. Opening its story writes a new one, if the [limits](#limits) allow it.

The model is set in `src/api/services/summary/model.ts`. Changing it affects new summaries only.

Built with Next.js 16, React 19, Tailwind CSS 4, the AI SDK (through Vercel AI Gateway) and Neon Postgres with Drizzle ORM. Deployed on Vercel.

## Limits

Two daily limits keep the cost of new summaries down. Both reset at midnight UTC, and saved summaries in the current format always open.

- **$1 across the site.** A new summary may start while less than $1 is counted. Each one in progress counts as $0.50 until its actual cost is known, and stays at $0.50 if it never is. One that starts just below the cap can take the day to about $1.50.
- **5 new summaries per visitor.** Attempts that fail count too, as they may have cost money, except those refused by a spending limit (the site's or the gateway's). Visitors are told apart by a hash of their IP address that changes daily; the address itself is never stored. The hash needs a secret, `VISITOR_ID_SECRET`, set in every Vercel environment. Without it no new summaries are written.

The monthly budget set in Vercel AI Gateway is the final backstop. The limits are in `src/api/services/limits/SummaryLimits.ts`.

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

Summaries and daily usage live in [Neon](https://neon.tech) Postgres, installed through the Vercel Marketplace. The project uses two separate databases:

| Database | Vercel environments  |
| -------- | -------------------- |
| First    | Production only      |
| Second   | Preview, Development |

This separation is what keeps preview deployments and local runs away from production data, so never connect one database to both groups. Both provide `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct, used for migrations).

The schema is in `src/api/services/storage/schema.ts`. To change it, edit that file, run `bun run db:generate` (no database needed) and commit the SQL it writes to `drizzle/`.

Vercel builds with `bun run build:vercel` (set in `vercel.json`), which applies pending migrations before `next build`. A failed migration stops the deployment. All previews share one database, so a migration on one branch affects the others. A migration older than one already applied (branches deployed or merged out of order) would be skipped, so that fails the deployment too. To apply migrations to your development database yourself, run `bun run db:migrate`.

### Recovering from a skipped migration

The deployment fails with `Not applied to this database: <names>`. If an applied migration file was edited, restore it. Otherwise it was skipped. Don't use `drizzle-kit drop`, which can lose the change or repeat one.

**Branch not merged yet:** merge the base branch first, resolving `schema.ts` to keep both sides' changes, then replace `drizzle/` with the base's version and generate one new migration:

```bash
git fetch && git merge origin/main   # conflicts in drizzle/ are replaced next
rm -rf drizzle && git checkout origin/main -- drizzle
bun run db:generate
```

Add back any hand-written SQL, then commit.

**Already merged:** keep the migration, and make it run again safely:

1. In each named `.sql` file, make every statement safe to repeat (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`).
2. In `drizzle/meta/_journal.json`, set its `when` to the current time (`bun -e 'console.log(Date.now())'`).
3. Run `bun run db:generate`. If it writes a migration, make that safe to repeat too.
4. Commit and deploy.

If a statement can't be made safe to repeat, or a later migration changed what it created, the database needs a manual repair instead.

**Preview database already ran part of the old version:** the new migration can fail there with `already exists`. Repair it by hand, or reset it (this deletes its summaries and daily usage) and redeploy:

```sql
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
DROP SCHEMA drizzle CASCADE;
```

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
