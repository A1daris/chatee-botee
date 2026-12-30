# ChateeBotee

[![CI](https://github.com/A1daris/chatee-botee/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/A1daris/chatee-botee/actions/workflows/ci.yml?query=branch%3Amain)

An interview practice chat for frontend developers. Pick a topic, answer a question, get feedback as it is written, and see a score with one thing to fix.

**Try it:** https://chatee-botee.vercel.app

**Status:** releases 1 to 3 of 9 are done. Release 4, saved sessions, is next. See [docs/tasks.md](docs/tasks.md).

![The practice page: a React question, an answer about list keys, the interviewer's feedback, and the score card](docs/screenshot.png)

## Project goals

- **Modern Next.js:** App Router, Server Components for reading data, and client code only where the page is interactive.
- **AI features that handle failure:** streaming, cancel, structured output checked with Zod, and tool calling.
- **Typed contracts:** one Zod schema for each request, response and AI output, shared by server and client.
- **Tested and shipped in small releases:** unit and browser tests on every pull request. Tests use a fake AI model, so they are fast and free.
- **Accessible:** a full practice session works with a keyboard and a screen reader.

## Stack

| Part         | Now                                                       | Planned                                     |
| ------------ | --------------------------------------------------------- | ------------------------------------------- |
| App          | Next.js, React, TypeScript, Tailwind CSS                  |                                             |
| AI           | Gemini through the AI SDK, Zod                            |                                             |
| Tests and CI | Vitest, React Testing Library, Playwright, GitHub Actions |                                             |
| Data         | JSON question bank                                        | Postgres, TanStack Query, Zustand, GraphQL  |
| Hosting      | Vercel                                                    | AWS S3 and CloudFront for the question bank |

## Run it locally

You need Node.js 26 and a free [Gemini API key](https://aistudio.google.com/api-keys).

```bash
npm install
cp .env.example .env.local   # then add your key
npm run dev
```

Open http://localhost:3000.

## Docs

- [Specification](docs/spec.md): what the app does, API contracts, limits
- [Tasks](docs/tasks.md): releases and progress
- [AGENTS.md](AGENTS.md): rules for AI coding tools

## Privacy

Answers are sent to Google's Gemini API. On the free tier, Google can use them to improve its products. Don't enter personal data.
