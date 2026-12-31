# Store summaries in Postgres instead of Firestore

Summaries were stored in Firestore, which suits looking up one summary by story but not the history and search features we expect to add. We are moving to Neon Postgres, installed through the Vercel Marketplace, and starting with an empty database because the old summaries use a retired format and cover only top-level comments.

## Considered Options

- **Stay on Firestore**: no migration, but the owner no longer wants to use it, and history and search would be harder to build.
- **Upstash Redis**: simpler for saving and looking up summaries, but a poor fit for history and search.

## Consequences

On the free plan the database suspends when idle, so the first request after a quiet period is slightly slower.
