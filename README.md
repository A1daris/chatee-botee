# ChateeBotee

[![CI](https://github.com/A1daris/chatee-botee/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/A1daris/chatee-botee/actions/workflows/ci.yml?query=branch%3Amain)

An interview practice chat for frontend developers who prepare for senior roles. Pick a topic, answer a question about a problem from real work, get feedback as it is written, and see a score with one thing to fix. The progress page shows your average for each topic and marks the weak ones.

**Try it:** https://chatee-botee.vercel.app

**Status:** releases 1 to 5 of 9 are done. Release 6, the smart next question and Web Vitals, is next. See [docs/tasks.md](docs/tasks.md).

<img src="docs/screenshot.png" width="560" alt="The practice page: an architecture question about micro-frontends, an answer, the interviewer's feedback, the score card, the time and the level menu">

## Project goals

- **Modern Next.js:** App Router, Server Components for reading data, and client code only where the page is interactive.
- **AI features that handle failure:** streaming, cancel, structured output checked with Zod, and tool calling.
- **Typed contracts:** one Zod schema for each request, response and AI output, shared by server and client.
- **Tested and shipped in small releases:** unit and browser tests on every pull request. Tests use a fake AI model, so they are fast and free.
- **Accessible:** a full practice session works with a keyboard and a screen reader.

## Technical decisions

- **The AI judges, and the code scores.** Models are often too kind when they choose a score themselves. So the model only lists the key points that the answer covers and the mistakes in it. [A small function](lib/score.ts) turns that into the score, and unit tests check its rules.
- **One judgment for the score and the feedback.** With two separate AI calls, the feedback could call a point missing that the score counted as covered. Now [one call](lib/ai/verdict.ts) writes the judgment first and the feedback after it. The first text comes a little later, but the score no longer needs a second request.
- **Errors keep their HTTP status, also with streaming.** The [chat endpoint](app/api/chat/route.ts) waits for the first text before it sends a response. If the AI fails earlier, the browser gets a real error status and a clear message, not a broken stream.
- **Stop also stops the server.** The Stop button also cancels the request to the AI, so it doesn't keep writing text that nobody reads.
- **Key points stay on the server.** The browser gets the question, but not the list of points that a good answer needs.
- **Tests don't call a real AI.** A [fake model](lib/ai/fake-model.ts) gives the same reply every time. It can't be switched on in a production build.
- **A separate check scores the real AI.** `npm run eval` sends [20 saved answers](evals/cases.ts) to the model and compares each score with the range that a person would accept. Claude wrote the answers and proposed the ranges, and Boris Sizov checked them. It runs when a pull request changes the scoring, and fails if fewer than 18 are in range or if an answer talks the AI into a good score. On Dec 30, 2026, both models had all 20 in range.
- **The daily limit only stops accidental overuse.** The database counts requests by a random visitor id in a cookie, [in one SQL statement](lib/daily-limit.ts), so requests at the same time can't pass the limit. A visitor who clears cookies starts again. The hard limit is the free AI quota with billing off.
- **The chat works without the database.** If the database is down, the user still gets feedback and a score, and a message says that the chat isn't being saved. A slow query stops after 3 seconds.
- **A deleted chat is hidden first and removed later.** It leaves [the list](components/session-list.tsx) at once, but the cached list changes only after the server confirms. So a failed delete shows the chat again in its place, also with several deletes at the same time.
- **The progress page shows its heading at once, and the scores stream in.** The static part is built in advance, and [the scores](app/progress/page.tsx) are read for each request. They come as HTML from the server, with [the averages from one SQL query](lib/db/progress.ts).
- **One bad answer doesn't make a topic weak.** [The rule](lib/progress.ts) needs at least 2 scored sessions and an average below 3.5.

Each task is one pull request, with checks in CI and a person who reviews and merges it. [AGENTS.md](AGENTS.md) has the rules for AI coding tools.

## Stack

| Part         | Now                                                                        | Planned                                     |
| ------------ | -------------------------------------------------------------------------- | ------------------------------------------- |
| App          | Next.js, React, TypeScript, Tailwind CSS                                   |                                             |
| AI           | Gemini through the AI SDK, Zod                                             |                                             |
| Tests and CI | Vitest, React Testing Library, Playwright, GitHub Actions                  |                                             |
| Data         | JSON question bank, Postgres on Neon with Drizzle, TanStack Query, Zustand | GraphQL                                     |
| Hosting      | Vercel                                                                     | AWS S3 and CloudFront for the question bank |

## Run it locally

You need Node.js 26 and a free [Gemini API key](https://aistudio.google.com/api-keys).

```bash
npm install
cp .env.example .env.local   # then add your key
npm run dev
```

Open http://localhost:3000.

To save chats, also add `DATABASE_URL`, a Postgres database, and run `npm run db:migrate` once. Without it, everything else works.

`npm test` also needs `TEST_DATABASE_URL`, a Postgres database only for tests. [.env.example](.env.example) explains it. Without a database, run `npx vitest run --project unit --project components`. `npm run test:e2e` runs the browser tests without a database, and `npm run test:e2e:db` those that need `TEST_DATABASE_URL`.

## Docs

- [Specification](docs/spec.md): what the app does, API contracts, limits
- [Tasks](docs/tasks.md): releases and progress
- [AGENTS.md](AGENTS.md): rules for AI coding tools

## Privacy

Answers are sent to Google's Gemini API. On the free tier, Google can use them to improve its products.

Chats are also saved in the app's database, with a random visitor id from a cookie. They are saved for 90 days after the last message. After that they can't be opened, and the next cleanup deletes them. You can delete a chat earlier, under "Your sessions". Clearing cookies removes your access to your chats, so delete them first.

Don't enter personal data.
