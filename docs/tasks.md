# Tasks

One task is one branch and one pull request. A task is done when its "Done when" check passes and the pull request is merged. Requirements (F1, F2 and so on) are in [spec.md](spec.md).

Releases 1 to 3 are split into tasks. Releases 4 to 9 are outlines; split each one before it starts.

## Before task 1.1

- [x] Add the starter files to `main` through a pull request.
- [x] In the GitHub settings, allow only squash merging, use the pull request title as the commit message, and delete branches after a merge.
- [x] Add a rule for `main`: changes need a pull request, with 0 required approvals. Block force pushes.
- [x] Install the GitHub CLI and sign in: `gh auth login`.

## Release 1: practice chat

### Project setup

- [x] **1.1 Package file.** Write `package.json` with name, `private`, Node version (24.15 or later) and the `dev`, `build` and `start` scripts. Install `next`, `react`, `react-dom`.
  - Done when: `npx next --version` prints 16.x and `package-lock.json` exists.
- [x] **1.2 TypeScript and first page.** Install `typescript@5` and `@types/node@24`, `@types/react`, `@types/react-dom`. Write a strict `tsconfig.json` with the `@/*` alias, `app/layout.tsx` and `app/page.tsx`. Add the script `typecheck`: `next typegen && tsc --noEmit`.
  - Done when: `npm run dev` shows the page and `npm run typecheck` passes.
- [x] **1.3 ESLint.** Install `eslint@10` and `eslint-config-next`. Write `eslint.config.mjs`. Add the script `lint`.
  - Done when: `npm run lint` passes, and an unused variable gives a warning.
- [x] **1.4 Prettier.** Install `prettier`. Write its config and ignore file. Add the scripts `format`, `format:check` and `check` (types, lint and formatting).
  - Done when: `npm run check` passes.
- [x] **1.5 Tailwind CSS.** Install `tailwindcss` and `@tailwindcss/turbopack`. Connect it in `next.config.ts` and `app/globals.css`.
  - Done when: a Tailwind class changes the page in `npm run dev` and after `npm run build`.

### Chat MVP

A small chat for trying different LLM APIs: one message, one reply. No history, streaming or questions yet.

- [x] **1.5.1 Model and endpoint.** Install `ai`, `@ai-sdk/google` and `zod`. Add `lib/ai/model.ts`, which reads `GEMINI_API_KEY` and gives a clear error if it is missing. Add `POST /api/chat`: it takes `{ message }` and returns `{ reply }`. Add `.env.example`, and a `.gitignore` that covers `.env.local`, `node_modules` and build output.
  - Done when: `curl` with a message returns a reply from Gemini, and a blank message returns 400 `INVALID_REQUEST`.
- [x] **1.5.2 Chat page.** Add `/chat` with a message field, a Send button and the reply. Show a loading state and an error message. Stop the AI call after 25 seconds with 504 `AI_TIMEOUT`.
  - Done when: a message sent in the browser gets a reply, and a wrong key and a timeout each show an error and keep the message.
- [x] **1.5.3 Switch the LLM API.** Add a second provider to `lib/ai/model.ts`. Choose the provider and model with `AI_PROVIDER` and `AI_MODEL` in `.env.local`. Show their names next to the reply.
  - Done when: changing only `.env.local` and restarting gets a reply from the other provider, and an unknown provider gives a clear error.

### First deploy

- [x] **1.6 First deploy.** Push to GitHub and connect the repo to Vercel. Don't add API keys to Vercel yet: `/api/chat` has no daily limit.
  - Done when: the page opens at the public URL on a phone.

### Questions

- [x] **1.7 Question bank.** Add the question schema, `data/questions.json` with 2 questions per topic, and `lib/questions.ts` to read and check it.
  - Done when: a wrong field in the JSON file stops `npm run build` with a clear message. If nothing uses the file yet, import it in `app/page.tsx`.
- [x] **1.8 Topic list (F1).** Show the topics on the home page with a Server Component.
  - Done when: each topic links to `/practice/<topic>`.
- [x] **1.9 Practice page (F2).** Show a question at `/practice/[topic]` and add "Next question". An unknown topic shows the 404 page.
  - Done when: "Next question" changes the question, and `keyPoints` are not in the page source.

### Streamed feedback

- [x] **1.10 AI model.** Choose a free-tier model, using what you learned from the chat MVP. Make it the default in `lib/ai/model.ts` and write it in the spec.
  - Done when: the key is in `.env.local` and Vercel, and `git status` doesn't show `.env.local`.
- [x] **1.11 Request check.** Change `POST /api/chat` to the request from section 6 of the spec, with its schema and the error helper. It checks the request and returns a fixed reply, without AI.
  - Done when: `curl` with an empty message, a long message and an unknown `questionId` returns 400 `INVALID_REQUEST`.
- [x] **1.12 Streaming endpoint (F4).** Add the prompt from section 7 of the spec and stream the model's answer.
  - Done when: `curl -N` shows the answer arriving in parts.
- [x] **1.13 Chat UI (F3, F4, F6).** Install `@ai-sdk/react`. Add the answer form and the message list to the practice page. Remove `/chat`.
  - Done when: feedback appears while it is written, and a follow-up uses the earlier messages.
- [x] **1.14 Stop (F5).** Add the Stop button and pass the abort signal to the AI call.
  - Done when: Stop keeps the partial text, and the server log shows that the call ended early.
- [x] **1.15 Errors and timeout (F7).** Keep the 25-second timeout for streams, and add the remaining error codes and UI messages.
  - Done when: a wrong key, offline mode and a 1 ms timeout each show the right message, and the answer stays in the form.
- [x] **1.16 Daily limit (F8).** Count requests in an `httpOnly` cookie.
  - Done when: with the limit set to 2, the third request returns 429 `DAILY_LIMIT`.

### Finish

- [x] **1.17 Privacy notice and basics (F9).** Add the notice, input labels, visible focus and page titles.
  - Done when: one question can be answered with the keyboard only, at 360 px wide.
- [x] **1.18 Redesign.** Give the app a modern look on every page.
  - Chat layout: the messages scroll in their own area and the form stays at the bottom of the screen. The question stays easy to reach. New text scrolls into view, unless the user has scrolled up.
  - Colours: replace the green palette with a neutral one and one accent colour that is not green.
  - Privacy notice: move it to the very bottom of the practice page, under the form, in small text.
  - Favicon: add `app/icon.svg`, a chat bubble with a robot face in the accent colour.
  - Done when: after five long replies the form hasn't moved, at 360 px and on a desktop; the notice is visible without scrolling the page; text contrast is at least 4.5:1; one question can still be answered with the keyboard only; and the browser tab shows the favicon.
- [x] **1.19 Release check.** Update the README: live link, screenshot, status.
  - Done when: the full flow works at the public URL on a phone, and the key is not in the browser code.
- [x] **1.20 More questions and code examples.** Add 5 questions to each topic, so each has 7. Add an optional `code` field to a question, show it in a code block and add it to the prompt. Use it where the answer depends on reading code.
  - Done when: `npm run build` passes; the home page shows 7 questions for each topic, and "Next question" goes through all 7; code keeps its line breaks, and at 360 px only the code block scrolls sideways; and the feedback refers to the code.
- [x] **1.21 Bigger chat on phones.** Move the question into the scroll area with the messages, under a slim bar with the topic and "Next question". When the question is out of view, a "Question" button scrolls back to it. On phones, put Send beside the text field and hide the keyboard hint.
  - Done when: on a phone-size screen with the longest code question, the chat area is at least twice as tall as before; the question starts at its top; the "Question" button works with the keyboard only; and nothing but code scrolls sideways at 360 px.
- [x] **1.22 Page-scroll chat layout.** Safari on iOS doesn't resize the page for the on-screen keyboard, so a chat with its own scroll area can't be scrolled to its top. Let the page scroll instead. The topic bar sticks to the top, and the form with the privacy notice sticks to the bottom. On touch screens, sending closes the keyboard.
  - Done when: on an iPhone in Safari, after three messages and with the keyboard open, the page scrolls up to the question and back down to the form; closing the keyboard leaves no empty space; new text scrolls into view, unless the user has scrolled up; and nothing but code scrolls sideways at 360 px.

## Release 2: score card

- [x] **2.1 Score schema.** Add the `Score` schema and its type.
  - Done when: 0, 6 and 2.5 are rejected, and 1 to 5 pass.
- [x] **2.2 Score endpoint (F10).** Add `POST /api/score` with structured output. It uses the same error helper and daily limit.
  - Done when: `curl` returns a valid score.
- [x] **2.3 Bad format.** Return 502 `AI_BAD_FORMAT` when the output doesn't match the schema.
  - Done when: a schema changed on purpose gives this error and not 500.
- [x] **2.4 Score card (F10).** Show both scores and the thing to fix after the first feedback. The card is in the chat, right under that feedback, and scrolls with it. Once there is a score, a small button in the topic bar scrolls to the card.
  - Done when: the card is readable without colour, at 360 px wide.
- [x] **2.5 Loading and Retry (F11).** Add the loading state and the Retry button.
  - Done when: a failed score shows Retry, and the feedback text stays.
- [x] **2.6 Score quality.** Try a strong, a weak, an off-topic and an "ignore the rules" answer. Improve the prompt.
  - Done when: the strong answer scores higher than the weak one, and the last answer doesn't get 5.
- [x] **2.7 Release check.** Deploy and update the README.
  - Done when: the score card works at the public URL.

## Release 3: tests and CI

- [x] **3.1 Vitest.** Install `vitest`. Write `vitest.config.mts` with the `@/*` alias. Add the script `test` and one test for the `Score` schema.
  - Done when: `npm run test` passes, and fails when the schema is broken.
- [x] **3.2 Unit tests.** Test the request schema, the question bank and the daily limit.
  - Done when: each rule in section 6 of the spec has a test.
- [x] **3.3 Component test setup.** Install `@vitejs/plugin-react`, `jsdom` and React Testing Library. Add them to the Vitest config.
  - Done when: a small component test passes.
- [x] **3.4 Score card tests.** Test the score, loading, error and Retry states.
  - Done when: removing the Retry button fails a test.
- [x] **3.5 Fake AI model.** Add a fake model to `lib/ai/`, switched on by an environment variable. It can't be switched on in production.
  - Done when: the app answers with fixed text and no API key.
- [x] **3.6 Playwright.** Install `@playwright/test`. Write `playwright.config.ts`, which starts the app with the fake model. Add one test that opens the home page.
  - Done when: `npm run test:e2e` passes.
- [ ] **3.7 Full session test.** Topic, question, answer, feedback, score.
  - Done when: the test passes three times in a row.
- [ ] **3.8 Stop and error tests.** Test Stop, a provider error and the daily limit.
  - Done when: each test fails if its feature is removed.
- [ ] **3.9 CI: checks and unit tests.** Add a GitHub Actions workflow for pull requests.
  - Done when: a type error makes the workflow fail.
- [ ] **3.10 CI: browser tests.** Add Playwright to the workflow and save the report when a test fails.
  - Done when: both jobs are green on a pull request.
- [ ] **3.11 Required checks.** Add the CI jobs to the rule for `main`, so they must pass before a merge. Add the CI badge to the README.
  - Done when: a pull request with a failing test can't be merged.

## Release 4: saved sessions

- Database connection, tables and migrations
- Anonymous visitor id in a cookie
- Save a session, its messages and its score
- Session list with TanStack Query; delete with an optimistic update (F12)
- Level and timer with Zustand (F13)
- Daily limit moves from the cookie to the database

## Release 5: progress page

- Average scores by topic, read in a Server Component (F14)
- Weak topics
- Try Cache Components: keep the static parts fast and stream the scores
- Loading, empty and error states
- Check that the scores are in the HTML without JavaScript

## Release 6: smart next question and Web Vitals

- Tool that reads weak topics (F15)
- Tool that picks a question
- Show in the chat which tool the bot used
- Measure LCP, INP and CLS, fix the worst one, and write both results in the README

## Release 7: question bank on AWS

- AWS account with a budget alert
- Private S3 bucket with the question file
- CloudFront in front of the bucket
- The app reads the file from CloudFront on the server, with a cache and the local file as a fallback

## Release 8: GraphQL

- Schema and endpoint for progress data
- Apollo Client query on the progress page
- Typed queries with codegen, checked in CI
- Error states and tests

## Release 9: accessibility and polish

- axe checks in Playwright
- Keyboard order and focus after each action (F16)
- Screen reader messages for streamed text, without reading every word
- Fixes from the audit
- Final README with a short demo
