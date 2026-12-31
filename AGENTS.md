# ChateeBotee

Interview practice chat for frontend developers. Next.js App Router, TypeScript, Gemini through the AI SDK.

- What to build: `docs/spec.md`
- What to do next: `docs/tasks.md`

## Commands

Each script exists only after the task that adds it.

- Dev server: `npm run dev`
- Types, lint and formatting together: `npm run check`
- Unit tests, one file: `npx vitest run path/to/file.test.ts`
- All unit tests, without a database: `npx vitest run --project unit --project components`
- Tests that need a database are named `*.db.test.ts` and use `TEST_DATABASE_URL`. `npm test` runs them too. Get each visitor id from `createTestVisitor()`, which deletes only that visitor's rows after the test.
- Browser tests, one file: `npx playwright test e2e/file.spec.ts`
- Browser tests that need a database are named `*.db.spec.ts` and use `TEST_DATABASE_URL`: `npm run test:e2e:db`. Get each page from `openBrowser()`, which deletes only that visitor's rows after the test.
- Scoring with the real AI: `npm run eval`. Run it after a change to the prompts, the model or the scoring rules. It takes a few minutes and uses the free quota.

## Workflow

- Work on one task from `docs/tasks.md` at a time. Change only what that task needs.
- Before you write config or use a library API, read its docs in `node_modules` (`next/dist/docs/`, `ai/docs/`). Next.js 16 and AI SDK 7 differ from older versions.
- Install only the packages that the task names. If another one is needed, stop and ask.
- Write config files by hand with only the options the project needs. Don't run `create-next-app` or other generators.
- When the task is done, run its "Done when" check and show the output. Then list each changed file with one line on why it changed, and stop. Don't start the next task.

## Git and pull requests

- One task is one branch and one pull request. Never commit to `main`.
- Start each task from an up-to-date `main`. Branch name: type, task number, short name, for example `feat/1.9-practice-page`.
- Commit messages and pull request titles use Conventional Commits: `feat(practice): show a question for a topic`. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`.
- The title says what changed, in the imperative, up to 72 characters, without the task number. The body says why, if the title is not enough.
- Commit, push and open the pull request with `gh pr create` only after an OK. The OK on a task's plan counts, as long as the work still matches the plan. Fill in `.github/pull_request_template.md` and put the task number there.
- A person merges, with "Squash and merge", so `main` has one commit per task.

## Database changes

The tables and the rules for saved data and migrations are in section 6 of `docs/spec.md`. For the work itself:

- Only one open pull request at a time has a migration. Previews share one database, and Drizzle skips a migration that is older than the last one it ran, without an error.
- Never edit a migration that has already run, not even on a preview. Add a new one.
- Never connect to the production database. Only the Vercel production build changes it.
- A function that reads, changes or deletes a visitor's data has the visitor id as a required argument, and a test with two visitors. The only exception is the cleanup of expired rows.
- Name each risk for saved data in the pull request, with the test that covers it. Show once that the test fails without the protection. Don't leave a risk for the reviewer to find.

## Decisions

- Server Components by default. Add `"use client"` only to the smallest component that needs state or browser events.
- Zod schemas in `lib/schemas/` are the source for request, response and AI output types. Use `z.infer`, don't write the type twice.
- Only `lib/ai/model.ts` imports a provider package, so the provider can change in one place.
- API errors always have the shape and codes from section 6 of `docs/spec.md`.
- Never log the text of an answer.
- `next dev` adds its own marked block to this file. Keep it and commit it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
