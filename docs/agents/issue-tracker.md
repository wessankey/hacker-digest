# Issue tracker: Linear

Issues and PRDs for this repo live in **Linear**: team **Personal**, project **Hacker Digest**. Use the Linear MCP tools (`mcp__claude_ai_Linear__*`) for every operation. If those tools aren't available or the connector isn't signed in, stop and ask the user to authorize the Linear connector. Don't fall back to GitHub Issues or local files.

## Conventions

- **Create an issue**: create it in team `Personal` and attach it to project `Hacker Digest`. Write the body in Markdown.
- **Read an issue**: fetch it by identifier (e.g. `PER-123`), along with its comments, labels, state, and any related or blocking issues.
- **List issues**: list issues in project `Hacker Digest`, filtering by state, label, or assignee as needed.
- **Comment on an issue**: add a comment to the issue.
- **Apply / remove labels**: update the issue's labels. Use the team's existing labels, and create a new label only when none fits.
- **Close**: move the issue to a completed state (or `Canceled` for won't-do), with a comment explaining why.

GitHub (`wessankey/hacker-digest`) still hosts the code and pull requests. Link the Linear issue identifier in PR titles or descriptions.

## When a skill says "publish to the issue tracker"

Create a Linear issue in team `Personal`, project `Hacker Digest`.

## When a skill says "fetch the relevant ticket"

Fetch the Linear issue by its identifier, including its comments.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a parent issue with **child** issues as tickets.

- **Map**: a single Linear issue in project `Hacker Digest` labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: a sub-issue of the map (set its parent to the map). Label it `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, assign it to the developer driving it.
- **Blocking**: Linear's native "blocked by" relations. A ticket is unblocked once every blocker is in a completed or canceled state.
- **Frontier query**: list the map's open sub-issues and drop any that have an open blocker or an assignee. The first in map order wins.
- **Claim**: assign the issue to me. This is the session's first write.
- **Resolve**: comment with the answer, move the issue to a completed state, then add a context pointer (gist + link) to the map's Decisions-so-far.
