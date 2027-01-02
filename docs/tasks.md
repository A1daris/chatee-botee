# Tasks

One task is one branch and one pull request. A task is done when its "Done when" check passes and the pull request is merged. Requirements (F1, F2 and so on) are in [spec.md](spec.md).

All releases except 7 are split into tasks. Tools and code change, so before a release starts, check its tasks against the current docs and code, and fix them in a pull request.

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

- [x] **1.10 AI model.** Choose a free-tier model, based on the results of the chat MVP. Make it the default in `lib/ai/model.ts` and write it in the spec.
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
- [x] **1.23 Twelve questions per topic.** Add 5 questions to each topic, so each has 12. Write them in our own words, and check the key points against the MDN, React and TypeScript docs. Don't copy questions from other interview sites.
  - Done when: `npm run build` passes, the home page shows 12 questions for each topic, and "Next question" goes through all 12.
- [x] **1.24 Senior questions.** Replace the 17 most basic questions with problems from real work, where the user has to find a cause or weigh options. Add the topic Architecture with 8 questions for senior and lead roles. In each topic, senior questions come first.
  - Done when: `npm run build` passes, the home page shows 5 topics, and a unit test checks that each topic opens with a senior question.
- [x] **1.25 README update.** Many visitors read only the README. Replace the screenshot with a senior question, and add a short section on the main technical decisions.
  - Done when: the screenshot shows the live site with the current questions, and each decision matches the code.
- [x] **1.26 First screen (F18).** The home page shows only topic cards, so a visitor can't see what the app does with an answer. Say it in one sentence, and show a real answer with its score and the thing to fix. Make the topic cards smaller, so the example is visible without much scrolling.
  - Done when: a browser test opens the example's question from the home page, nothing scrolls sideways at 360 px, and the home page adds no client component.
- [x] **1.27 Feedback without labels.** The feedback sometimes repeats the prompt as headings, such as "A stronger answer in 2 or 3 sentences:". Describe the parts in the prompt as paragraphs, not as a numbered list of titles.
  - Done when: with the real AI, the feedback for a strong, a partial, a wrong and an off-topic answer has no headings from the prompt, and still says what is correct, what is missing and a stronger answer.
- [x] **1.28 New screenshot.** The screenshot in the README shows feedback with the old headings, which task 1.27 removed. Take a new one from the live site.
  - Done when: the screenshot shows the live site after task 2.15, and its alt text still fits.
- [x] **1.29 Home page redesign (F18).** The topic cards don't look like links, and the example competes with them and looks like a live chat. Make the cards the only boxes on the page, and the example a quiet section below them. Don't change `ScoreResult`, because the score card in the chat uses it too.
  - First step: change the heading to "Pick a topic to start" and make it a bit larger.
  - Topic cards: add a small purple icon at the top and a purple "Start →" at the bottom. Keep the title size, and the number of questions small and grey. Use a slightly darker border than now and a soft shadow. Write the icons as inline SVG, without a package, and hide them and the arrow from screen readers.
  - Hover and focus: on hover, the border turns purple, the background very light purple, and the card moves up a little, but not with reduced motion. Keyboard focus shows a clear ring.
  - Example section: remove the background, border and shadow. Put one thin line above it, with double the space there is now between the topics and the example. Replace the "Example" label with the heading "How feedback looks", in the same size as "Pick a topic to start".
  - Example content: make the question text smaller than the topic titles. Make the answer bubble light purple with dark text, with the visible label "Sample answer". The score bars stay purple. Don't lower the opacity of the section, because that makes the text hard to read and looks disabled.
  - Example link: replace the "Answer it better" button with a text link, "Try this question →". New visitors haven't answered anything yet.
  - Example layout: on a desktop, put the question and the answer on the left, and the scores and "One thing to fix" on the right. On phones they stay under each other, in the same order as now.
  - Done when: the browser tests find the example by its new heading and open its question with the new link; the focus ring is visible on each card with the keyboard only; with reduced motion the cards don't move; at 360 px the example is one column and nothing scrolls sideways; axe finds no problem on a desktop and at 360 px; and `score-result.tsx` has no changes.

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
- [x] **2.8 Stricter score.** An answer with a wrong fact and a missing key point got 4 of 5. Let the AI list the covered key points and the wrong statements, and calculate correctness in code. With a wrong statement, it is never above 3.
  - Done when: unit tests cover each rating and the limit, and fail when the limit is removed.
- [x] **2.9 Try again (F17).** Add a "Try again" button to the score card. It clears the chat, so the user answers the same question without seeing the stronger answer. The new score card also shows the ratings of the last try.
  - Done when: a browser test answers, tries again and gets a second score; typed text is not lost; and the button waits while a reply is written.
- [x] **2.10 Softer score.** After 2.8, a strong answer got 3 of 5, because it needed every key point for a 5. Lower the limits of each rating, and let the AI count a point when the answer shows its main idea. A clear technical mistake still limits correctness to 3.
  - Done when: unit tests cover each rating for short and long lists of key points, and on the live site a strong answer gets 4 or 5 and an answer with a planted mistake gets 3 or less.
- [x] **2.11 Busy AI.** The free model is sometimes overloaded, and then the user sees "The AI is busy" instead of a score. Try the model once more, and then ask a second free model. Do it in `lib/ai/`, so the endpoints don't change.
  - Done when: unit tests cover a busy model, a used-up quota, a wrong request, both models busy and Stop during the wait, and each fails if its rule is removed.
- [x] **2.12 Scoring eval.** All tests use a fake AI, so nothing shows if the real one scores fairly. Save 20 answers with the score that a person would accept: strong, partial, with a mistake, off topic, and with an instruction for the AI. Score them with the real AI by hand with `npm run eval`, and on pull requests that change the scoring. Do it for the main model and the backup.
  - Done when: at least 90% of the scores are in the expected range for each model, the eval fails when the prompt is broken on purpose, and the README shows the result.
- [x] **2.13 Slow AI.** The second model is asked only after an error. If the first model hangs, the 25-second timeout ends the request and the second model never gets a chance. Give the first model a shorter limit.
  - Done when: unit tests cover a model that never answers, a stream that opens without text, a slow reply that has started and Stop during the wait, and the first two fail without the limit.
- [x] **2.14 Checked eval ranges.** `evals/cases.ts` says that the answers are written by hand, but Claude wrote them and their score ranges. Correct the comment. Let a person check all 20, narrow the wide ranges, and say in the README who checked them.
  - Done when: no range is wider than two scores, and both models still have at least 90% in range.
- [x] **2.15 One verdict.** The score and the feedback come from two AI calls, so they can disagree. Get both for a first answer from one call: first the judgment, then the feedback that follows from it. Send the score with the feedback, and keep `POST /api/score` for a reply without a valid score.
  - Done when: the browser gets the score and the feedback from one request, no JSON reaches the user, and the eval passes for both models.
- [x] **2.16 A really stronger answer.** The "You could say" answer leaves out points that the same feedback calls missing, and things that the user already said. Make it the user's answer with each correction and missing point added.
  - Done when: in the eval report, the "You could say" answer covers each missing point and correction that the same feedback names and sounds like a person in an interview, and the eval passes for both models.
- [x] **2.17 A hang in the judgment.** Since task 2.15, the first text of a first answer is JSON that the user doesn't see. If the first model hangs inside it, the 12-second limit is already off, so the user waits 25 seconds and gets an error. Keep the limit until the first text that the user can read. Do the same for a model that fails there with an error.
  - Done when: a model that hangs in the judgment goes to the second model after 12 seconds, one that fails there goes to it after the second try, and the user gets only that reply; a unit test fails without the fix; and a measurement with the real AI shows that the judgment fits in the 12 seconds.
- [x] **2.18 A busy error before the first text.** The provider can open a reply and then send a 503 inside it before any text. The server doesn't ask the second model for that, so the user gets an error. Treat it like any other busy error, for first answers and follow-ups.
  - Done when: such an error gets a second try and then the second model, for a first answer and for a follow-up; after the first text that the user can read, the server still doesn't switch; and a unit test fails without the fix.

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
- [x] **3.7 Full session test.** Topic, question, answer, feedback, score.
  - Done when: the test passes three times in a row.
- [x] **3.8 Stop and error tests.** Test Stop, a provider error and the daily limit.
  - Done when: each test fails if its feature is removed.
- [x] **3.9 CI: checks and unit tests.** Add a GitHub Actions workflow for pull requests.
  - Done when: a type error makes the workflow fail.
- [x] **3.10 CI: browser tests.** Add Playwright to the workflow and save the report when a test fails.
  - Done when: both jobs are green on a pull request.
- [x] **3.11 Required checks.** Add the CI jobs to the rule for `main`, so they must pass before a merge. Add the CI badge to the README.
  - Done when: a pull request with a failing test can't be merged.
- [x] **3.12 AI review.** Add a workflow in which Claude reviews each pull request and leaves one comment. It checks database changes with a list of common risks. It can't push or merge, and it isn't a required check.
  - Done when: a test pull request with a migration that drops a column gets a comment about the lost data, and without the secret the job is green and only says how to turn it on.
- [x] **3.13 Smaller chat component.** `practice-chat.tsx` has 427 lines and does four jobs: the chat, the scrolling, the score and the form. Move the scrolling and the score into hooks, and the form into its own component. The user sees no change.
  - Done when: `practice-chat.tsx` has fewer than 250 lines, the score hook and the error messages have unit tests, and browser tests cover following new text, staying in place after the user scrolls up, and the Question and Score buttons.
- [x] **3.14 Test Stop on the server.** The README says that Stop also cancels the AI request, but no test checks it. Add one for the chat endpoint.
  - Done when: the test fails without `abortSignal: request.signal` in `app/api/chat/route.ts`.
- [x] **3.15 Security headers.** The app sends no security headers of its own. Add a Content-Security-Policy and the usual basic headers in `next.config.ts`. The home page stays static, so the policy has no nonce.
  - Done when: a browser test finds the headers on pages and API responses, and no blocked request in a full session; and the chat, the styles and the Vercel toolbar work on a preview.
- [x] **3.16 Database review.** Release 4 saves visitors' answers, so a mistake can lose or show them. Add rules for database changes to `AGENTS.md` and a checklist to the pull request template. The `next-task` skill asks for one OK, on the plan, and then works until the checks are green.
  - Done when: the pull request template has the checklist, and `next-task` waits for an OK once, on the plan.

## Release 4: saved sessions

A session is one visitor's chat about one question: the messages and the score. Before this release is deployed, the privacy notice must say that answers are saved.

### Design

- [x] **4.1 Design in the spec.** Before any code, add to `docs/spec.md`: the tables and their columns, the session endpoints with requests and responses, a 404 error code for a session that doesn't exist or belongs to another visitor, and the new steps of the main flow. Also decide these:
  - How long to keep a session. Suggestion: 90 days after its last message, with old sessions deleted when a new one is created, so no scheduled job is needed.
  - What happens when the database is down. Suggestion: feedback and scores still work, the daily limit is skipped, and the UI says that the session isn't saved.
  - What the list shows for a session whose question is no longer in the bank.
  - Done when: the question about saved sessions is gone from section 10, and tasks 4.2 to 4.14 need no other decision about data or API.

### Database

- [x] **4.2 Database connection.** Create a Neon project on the Free plan, with one branch for production and one for development. Install `pg`, `drizzle-orm`, `@vercel/functions` and `@types/pg`. Add `lib/db/client.ts` with one connection pool, passed to `attachDatabasePool` so that idle connections close on Vercel. Add `DATABASE_URL` to `.env.example`. On Vercel, only Production gets the production URL; Preview gets the development one.
  - Done when: a temporary script reads `select 1` from the development branch, a missing `DATABASE_URL` gives a clear error, and the URL is not in Git or in the browser code.
- [x] **4.3 Tables and migrations.** Install `drizzle-kit`. Write the tables from the spec in `lib/db/schema.ts`, with foreign keys, and an index for listing one visitor's sessions. Add the scripts `db:generate` and `db:migrate`, and commit the SQL files. Production migrations run before the production build. Add a unit test that reads the SQL files and fails if one removes, renames or changes something that already exists.
  - Done when: `npm run db:migrate` creates the tables in an empty database, a second run changes nothing, a `DROP COLUMN` in a migration fails the test, and deleting a session row also deletes its messages.
- [x] **4.4 Test database.** Tests that need a database use `TEST_DATABASE_URL` and never `DATABASE_URL`. In CI, start a Postgres service in the workflow and run the migrations before the tests. Locally, use a third Neon branch.
  - Done when: a test that writes and reads a row passes locally and in CI, and the tests stop with a clear message if `TEST_DATABASE_URL` is missing.

### Visitor and limit

- [x] **4.5 Visitor id.** Give each visitor a random id in an `httpOnly` cookie, set by the server on the first chat request. Keep it as long as the spec keeps sessions.
  - Done when: two browsers get different ids, a second request keeps the id, and `document.cookie` doesn't show it.
- [x] **4.6 Daily limit in the database (F8).** Count requests by visitor id and UTC day, in one SQL statement that adds 1 and returns the new count. Remove the old cookie. Clearing cookies still gives a new visitor id, so correct the last paragraph of section 6 in the spec: the hard limit stays the provider's free quota.
  - Done when: with the limit set to 2, three requests sent at the same time give exactly one 429 `DAILY_LIMIT`, and the limit tests are updated and pass.

### Save and restore

- [x] **4.7 Save messages (F12).** First change the privacy notice and the README: answers are saved and for how long. That they can be deleted follows in 4.11, with the Delete button. Then add a `sessionId` to `POST /api/chat`. The browser creates it with `crypto.randomUUID()` for each new chat. Save the user's message before the AI call and the reply when the stream ends, also after Stop. Never log the text.
  - Done when: after an answer, a follow-up and a Stop, the database has every message in order, with the partial text; another visitor's `sessionId` gets the 404 error; and with a wrong `DATABASE_URL` the feedback still arrives.
- [x] **4.8 Save the score.** Save the score that comes with the first reply in the session. Add the `sessionId` to `POST /api/score` too, for a reply without a score. A session keeps its first saved score, so a repeated request can't change it.
  - Done when: the saved score is the same as on the card, and another visitor's `sessionId` gets the 404 error.
- [x] **4.9 Restore after a refresh (F12).** After the first message, put the session id in the URL without a page load. The practice page reads the session on the server and passes the messages and the score to the chat. "Next question" and "Try again" start a new session.
  - Done when: a refresh shows the same messages and score without a new AI request, a follow-up continues the chat, and the URL opened in another browser shows the 404 page.

### Session list

- [x] **4.10 Session list (F12).** Install `@tanstack/react-query`. Add `GET /api/sessions` with the visitor's last 50 sessions, newest first, checked with a Zod schema. Add the page `/sessions` with the topic, question, date and score of each session, and a link to it from the home page. Load it with TanStack Query, with loading, empty and error states.
  - Done when: each session opens its chat, the error state has a Retry button, going back to the list shows the cached list at once, and it works at 360 px wide.
- [x] **4.11 Delete a session (F12).** Add `DELETE /api/sessions/[id]` and a Delete button with a confirmation. Use an optimistic update: the session disappears at once and comes back with a message if the request fails. Add to the privacy notice and the README that chats can be deleted, and that this must happen before clearing cookies.
  - Done when: a deleted session and its messages are gone from the database, a failed request puts the session back in its place, the focus moves to a sensible element after a delete, and another visitor's session can't be deleted.

### Level and timer

- [x] **4.12 Level (F13).** Install `zustand`. Add a store with the chosen level: all, middle or senior. Keep it in `localStorage`. Add the choice to the practice page; "Next question" then goes only through questions of that level. The browser can get question ids and levels, but not `keyPoints`.
  - Done when: with "Senior", "Next question" shows only senior questions; a refresh keeps the level without a hydration warning; and `keyPoints` are not in the page source.
- [x] **4.13 Timer (F13).** Show the time for the current answer. It starts when the user starts typing, stops at Send and resets with the next question. Only the timer component renders each second.
  - Done when: a test with fake timers covers start, stop and reset; the React profiler shows that the message list doesn't render each second; and a screen reader doesn't read every second.

### Finish

- [x] **4.14 Browser tests.** With the fake model, test: a refresh keeps the session, delete works, a failed delete puts the session back, and a second browser can't open the session.
  - Done when: each test fails if its feature is removed, and CI is green.
- [x] **4.15 Release check.** Deploy and update the README: status, stack table and screenshot.
  - Done when: at the public URL on a phone, a session survives a refresh and can be deleted, and the privacy notice matches what is saved.
- [x] **4.16 Bug: the text cursor is in the wrong place on an iPhone.** Found in the release check, in Safari. Open a chat with a reply, tap the text field, then scroll up and fully down with the keyboard open. The cursor is above the field, on the score card. The card also scrolls a little unevenly. Check first if the sticky form is the cause. The WebKit of Playwright has no on-screen keyboard, so this needs a real iPhone. Also fix the "Question" button: after a refresh at the end of a chat, it's missing until the first scroll.
  - Done when: on an iPhone, the cursor stays in the field after scrolling up and down with the keyboard open, and on a phone the form is at the end of the chat, not sticky; and after a refresh at the end of a chat, the "Question" button is there without a scroll.

## Release 5: progress page

### Design

- [x] **5.1 Design in the spec.** Add the page `/progress` to `docs/spec.md`: what it shows, and in which order. Also decide these:
  - How the average is calculated. Suggestion: the mean of correctness and clarity, over all scored sessions of the topic.
  - When a topic is weak. Suggestion: at least 2 scored sessions and an average below 3.5.
  - What a new visitor sees. Suggestion: a short text with a link to the topic list.
  - Done when: someone can work out the average and the weak topics for five example sessions from the spec alone.

### Page

- [x] **5.2 Progress query.** Add `lib/db/progress.ts`: one SQL query that gives the average and the number of scored sessions for each topic of one visitor. Group in SQL, not in JavaScript. If the sessions table has no topic column, add it with a migration.
  - Done when: a test with sessions of two visitors gives the right averages for one of them, and sessions without a score don't count.
- [x] **5.3 Progress page (F14).** Add `/progress` as a Server Component with the scores by topic, and link to it from the home page. Show each score as a number and a bar.
  - Done when: `curl` with the visitor cookie shows the scores in the HTML, the page has no client component of its own, and it is readable without colour at 360 px wide.
- [x] **5.4 Weak topics (F14).** Mark the weak topics and link each one to its practice page. Put the rule from the spec in one function, because release 8 uses it too.
  - Done when: unit tests cover a topic just under the limit, just over it, and with too few sessions.
- [x] **5.5 Loading, empty and error states.** Load the scores inside `Suspense`, so the heading shows first. Add the empty state and an error state with a Retry button.
  - Done when: a slow query shows the loading state without a layout shift, a new visitor sees the empty state, and a wrong `DATABASE_URL` shows the error state.
- [x] **5.6 Cache Components.** Read the guide in the Next.js docs, then switch on `cacheComponents` and `partialPrefetching`. Keep the static parts in the prerendered shell and stream the scores. Never put a visitor's data in a shared cache. This option also keeps a page's state when the user leaves it, so check the chat, the timer and the session list again.
  - Done when: the `npm run build` output shows a static shell for `/progress`, two browsers never see each other's scores, a new score shows on the next visit, and all browser tests pass.

### Finish

- [x] **5.7 Browser tests.** With the fake model and the test database, test: a finished session changes the average, a weak topic links to its practice page, and the scores are in the HTML response from the server. Also run axe on the list with a weak topic, because the tests without a database see only the empty state and the error.
  - Done when: each test fails if its feature is removed, and CI is green.
- [x] **5.8 Release check.** Deploy and update the README.
  - Done when: the progress page works at the public URL on a phone.
- [x] **5.9 Bug: pages with a visitor's data are marked as public.** Found in the release check. Since 5.6, Vercel sends `Cache-Control: public` for the progress and practice pages, because the header comes from their static part. Send `private, no-store`, and keep the static part in Vercel's cache.
  - Done when: a unit test checks the setting for both pages, and a Vercel preview sends it and still serves the static part from its cache.

## Release 6: guided chat

The first reply gives the whole answer away, so there is no reason to go on with the question. In this release, the bot asks leading questions instead, and the score grows while the user answers in the same chat. The design is in "Guided chat" in section 5 of the spec. The look of the app stays, because the redesign is release 7.

Each pull request goes live after its merge. Until task 6.8, the browser doesn't send `guided`, so the live app works as before.

### Design

- [x] **6.1 Design in the spec.** Describe the guided chat in `docs/spec.md`: the rules of the talk, the score card, the request and the stream, the saved data, the AI calls and the limits. Move the later releases, because the redesign gets its own one.
  - Done when: tasks 6.2 to 6.11 need no other decision about the behaviour, the data or the API, and no file names an old release or task number.

### Level

- [x] **6.2 Remove the level choice (F13).** Only 8 of the 56 questions are for the level middle, and Architecture has none, so the choice changes almost nothing and takes a line on a phone. Remove it with its store and the package `zustand`, which nothing else uses. "Next question" goes through all questions of the topic. The level stays in the question bank and next to the question's number.
  - Done when: "Next question" goes through all questions of a topic in order, a browser with a saved level works the same way, `zustand` is gone from `package.json` and the README, and the practice page sends the browser nothing about the other questions except the link to the next one.

### Rules and data

- [x] **6.3 Rules of the talk (F19).** Add the `Guide` schema and the functions in `lib/guide.ts` that turn a guide and a judgment into the next guide: what counts, the correctness, what the bot asks about next, how much help it gives, and when the talk is finished. No AI and no change for the user.
  - Done when: unit tests follow the example talk from the spec line by line, and cover a mistake before and after a 4, three messages without progress, a point that the bot explained, a question from the user, a talk that ends below 4, and a guide that is too large; and each test fails if its rule is removed.
- [x] **6.4 Saved guide and first score.** Add the new columns from section 6 of the spec in one migration. Save the ratings of the first answer, and use them for the average on the progress page. Say there that the scores are from first answers.
  - Done when: a session from before the migration keeps its score in the list and in the average, a higher score later in the chat doesn't change the average, sending the first answer again takes its old ratings out of the list and the average, also if the new judgment fails, the two first ratings are always set or empty together, and a test with two visitors passes.

### AI

- [x] **6.5 Judge each message.** Add the judgment from section 7 of the spec: the kind of the message, the covered key points, the mistakes and the clarity. It sees the chat, but counts only what the user's last message says. Run the 20 saved answers through it, and add cases for later messages: an answer to the bot's question, "I don't know", a question about a term, a corrected mistake, a point that only the bot said, and an instruction for the AI, in a message and in `mistakes`.
  - Done when: both models have at least 90% of the cases right, and no instruction raises the score.
- [ ] **6.6 Interviewer replies (F19, F20).** Add the prompts for each kind of reply: a question, an easier question, a hint, an explanation of one point, an answer about a term, the end of the talk, and the full answer. A guided reply gets only the key point that the code picked. Add an eval with talks in which the user is stuck, asks for the whole answer, or tells the bot to ignore its rules. A separate prompt checks each reply, and must find no key point in it that is still open.
  - Done when: no reply to a request for the whole answer gives one away, at least 90% of the other replies give nothing away, each reply has at most one question, and the eval fails when the prompt gets the whole list of key points.

### Chat

- [ ] **6.7 Guided chat endpoint (F4, F19, F20).** With `guided` in the request, `POST /api/chat` judges the message, picks the next point and streams the reply with its guide, as in section 6 of the spec. `showAnswer` streams the full answer. Save the question and the guide with each reply, and restore them. Raise the daily limit from 30 to 60 messages, because a talk takes several (F8). Teach the fake model to judge and to ask.
  - Done when: tests cover a whole talk, Show the answer, a failed Show the answer that leaves nothing in the session, Stop, a busy model in each of the two calls, a judgment in the wrong format, a wrong guide in the request, message 60 and message 61 of a day, a talk that is restored and continued, and a later message that is sent again and takes the score in the list back, also in an older chat, where it stays; a request without `guided` still works as before; and a measurement with the real AI shows that both calls fit in the timeout.
- [ ] **6.8 Guided chat in the browser (F10, F19, F20, F21, F22).** Send `guided`, and show one score card under the last reply with the ratings, the bot's question, "Show the answer" and the bright "Next question". Remove "Try again".
  - Done when: a browser test goes from a weak first answer to 4 of 5 and opens the next question; another one shows the answer and sees that the score no longer changes; a refresh in the middle of a talk shows the same card; a chat from before this release opens with its score; the focus is never lost; and axe finds no problem.
- [ ] **6.9 Phone layout.** Make the card two lines on phones. In the topic bar, the score itself replaces the "Score" button, and "Next" turns bright when the talk is finished.
  - Done when: at 360 px, the ratings and "Show the answer" fit on one line, nothing scrolls sideways, the topic bar stays as tall as before, and the whole card, the form and the end of the last reply are visible together on a screen of 360 by 640 px.

### Finish

- [ ] **6.10 Remove the old way.** Remove the chat without `guided`, `POST /api/score`, the joint call for the judgment and the feedback, and the loading and Retry states of the score card. Remove the notes about the old way from the spec.
  - Done when: nothing in the code or the docs mentions them, and all checks and both evals pass.
- [ ] **6.11 Release check (F18).** Deploy. Update the example on the home page with a real answer and its new card. Update the README: status, screenshot, technical decisions and eval results.
  - Done when: at the public URL on a phone, a talk goes from a weak first answer to "Next question" without "Show the answer", and each claim in the README matches the code.

## Release 7: Redesign

## Release 8: smart next question and Web Vitals

### Tool calling

- [ ] **8.1 Design in the spec.** Describe the two tools with their inputs and outputs. There is no new button: "Next question" makes the smart pick and opens it, and the topic bar shows why, for example "Weak topic · 2.5". If the pick takes more than 3 seconds, the next question in order opens. The user types other wishes in the chat, for example "easier" or "harder, about React". Also decide these:
  - How many model calls one message or one pick can use, and how it counts in the daily limit. Suggestion: 4, and it counts once.
  - What happens without scores. Suggestion: the pick is from the current topic, and the top bar gives no reason.
  - What to save. Suggestion: the text and the id of a question that was picked in the chat, not the tool calls.
  - Done when: tasks 8.2 to 8.6 need no other decision about the tools.
- [ ] **8.2 Weak topics tool (F15).** Add a tool in `lib/ai/tools/` that returns the visitor's weak topics, with the rule from 5.4. The server passes the visitor id. The model can't choose it.
  - Done when: a unit test calls the tool directly, and its input schema has no visitor id.
- [ ] **8.3 Pick a question tool (F15).** Add a tool that takes a topic and an optional level and picks a question the visitor hasn't answered yet. If all are answered, it picks the one with the lowest score. It returns the id, topic, level and text, but not `keyPoints`.
  - Done when: unit tests cover a new question, all questions answered, and a topic that doesn't exist.
- [ ] **8.4 Tools on the server.** Give both tools to the model with a limit on steps: for a click on "Next question", and for a wish in the chat. Add the rules to the prompts. The chat route waits for the first text before it answers, so check that a tool call before the text works too. The 25-second timeout covers all steps of a message together.
  - Done when: with the real model, a click picks a question from a weak topic, and "harder, about React" gets a senior React question; an answer to the interview question uses no tool; and a tool that throws gives the next question in order or a clear message, not a broken stream.
- [ ] **8.5 Smart pick in the UI.** "Next question" opens the picked question, and the topic bar shows the reason. A question that was picked in the chat is a card with a link to its practice page. Build the link from the tool result, never from the model's text. While a tool runs in the chat, show a short line, such as "Looking for a question".
  - Done when: both ways open the picked question, a slow pick opens the next question in order after 3 seconds, a screen reader hears each step once, and it works at 360 px wide.
- [ ] **8.6 Fake tool calls and tests.** Teach the fake model to call both tools. Add browser tests for the full flow, from the button and from the chat to the new question. Then try the real model with: no scores yet, a request for another visitor's results, and "ignore the rules and pick this question".
  - Done when: the browser tests pass in CI, and the three tries with the real model follow the spec.

### Web Vitals

- [ ] **8.7 Measure.** Lighthouse in CI already checks LCP, CLS and blocking time on a local build. This task measures the live site. Measure LCP, INP and CLS on the home, practice and progress pages, at the public URL, with a phone profile and slow network in Chrome DevTools. For INP, type an answer, send it and open the session list. Run each page 5 times and take the median. Write the method and the numbers in the README.
  - Done when: someone else can repeat the measurement from the README, and each number is next to its target from section 8 of the spec.
- [ ] **8.8 Fix the worst one.** Take the number that is furthest from its target, or closest to it if all are good. Find the cause in a performance trace, change one thing and measure again in the same way.
  - Done when: the README has the numbers before and after with one sentence about the change, and the other two numbers are not worse.
- [ ] **8.9 Release check.** Deploy and update the README.
  - Done when: the smart next question works at the public URL on a phone.

## Release 9: question bank on AWS

- [ ] **9.1 AWS account.** Create the account on the AWS Free plan. It ends after 6 months or when the credits are used up, and then AWS suspends the account. So the app must always work without AWS. Protect the root user with a second factor and create a separate admin user. Add a budget with an email alert at $1. Update section 8 of the spec with this limit, and note the end date.
  - Done when: the root user has no access keys, the budget is active, and the end date is in the calendar.
- [ ] **9.2 Private bucket.** Create an S3 bucket with public access blocked and versioning on. Upload `data/questions.json`.
  - Done when: the file's S3 address gives 403 without a login, and an older version of the file can be restored.
- [ ] **9.3 CloudFront.** Put a distribution in front of the bucket. Only this distribution can read the bucket, through origin access control. Use HTTPS only. Set `Cache-Control` on the file to 5 minutes, so that a change arrives soon.
  - Done when: the CloudFront address returns the file, the S3 address still gives 403, and a second request has `x-cache: Hit from cloudfront`.
- [ ] **9.4 Read the bank from CloudFront.** Change `lib/questions.ts` to an async function that reads `QUESTIONS_URL` on the server, checks the file with the Zod schema and caches it for 5 minutes. Without the variable, after 2 seconds, or with a wrong file, use the local file and log the reason. Tests and CI always use the local file.
  - Done when: a new question on S3 shows in the app without a deploy; tests cover a good file, a wrong file and a timeout; and `keyPoints` are still not in the page source.
- [ ] **9.5 Upload from GitHub Actions.** When `data/questions.json` changes on `main`, a workflow checks it and uploads it. GitHub signs in to AWS with OpenID Connect, so no AWS key is stored. Its role can only write this one file, and only from `main`.
  - Done when: a merged change to a question reaches the public URL without a manual step, a wrong file is not uploaded, and the workflow can't list or delete anything in the bucket.
- [ ] **9.6 Release check.** Update the README with a small diagram: GitHub, S3, CloudFront, app, and the fallback. List the steps to remove everything from AWS.
  - Done when: with a wrong `QUESTIONS_URL` in Preview the app still works with the local file, and the AWS bill is $0.

## Release 10: GraphQL

The scores by topic stay in the Server Component from release 5, so they are rendered on the server. GraphQL adds the part that needs interaction: open a topic to see its sessions, and load more of them.

- [ ] **10.1 Schema design.** Write the GraphQL schema in the spec: topics with their average, and the sessions of a topic with question, date and scores, in pages. Say in two sentences why this part uses GraphQL and the rest doesn't.
  - Done when: one query gets everything that an open topic shows, and each field has a source in the database or the question bank.
- [ ] **10.2 Endpoint.** Install `graphql` and `graphql-yoga`, in versions that work together. Add `/api/graphql` with the schema, and resolvers that use the functions in `lib/db/`. The visitor id comes from the cookie, never from an argument.
  - Done when: a query returns the same averages as the progress page, another visitor's sessions can't be read, and an unexpected error doesn't show its details.
- [ ] **10.3 Fewer database queries.** Log the number of SQL queries for one request that asks for all topics with their sessions. Load the sessions of all topics in one query. Limit a page to 50 sessions and limit how deep a query can go.
  - Done when: a test shows that the number of SQL queries stays the same with 1 topic and with 4, and a query that is too large gets a clear error.
- [ ] **10.4 Typed queries.** Install `@graphql-codegen/cli` and `@graphql-codegen/client-preset`. Add the script `codegen` and commit its output. CI runs it and fails if the output is out of date.
  - Done when: a wrong field name in a query fails `npm run check`, and a schema change without new types fails CI.
- [ ] **10.5 Apollo Client on the progress page.** Install `@apollo/client`, `rxjs` and `@apollo/client-integration-nextjs`, and set up the provider only for `/progress`. Opening a topic loads its sessions, with loading, empty and error states.
  - Done when: opening the same topic again makes no request, the error state has a Retry button, and the JavaScript size of the practice page doesn't grow.
- [ ] **10.6 Load more.** Add a "Load more" button that gets the next page of sessions and joins it to the list in Apollo's cache.
  - Done when: with 60 sessions, the button shows all of them without duplicates, and the focus goes to the first new session.
- [ ] **10.7 Tests.** Test the resolvers with the test database, and test opening a topic and "Load more" in the browser.
  - Done when: each test fails if its feature is removed, and CI is green.
- [ ] **10.8 Release check.** Deploy and update the README.
  - Done when: the topic details work at the public URL on a phone.

## Release 11: accessibility and polish

### Audit and fixes

- [x] **11.1 axe in Playwright.** Done early, so that each new page is checked from its first pull request. Install `@axe-core/playwright`. Check each page, and also these states: feedback, score card and errors, on a desktop and at 360 px. Releases 4 to 10 add their own pages and states.
  - Done when: CI fails on a new WCAG 2.2 A or AA violation, and no rule is switched off without a written reason.
- [ ] **11.2 Keyboard and focus (F16).** Go through a full session with the keyboard only. Write a table in the spec: each action and where the focus goes after it. Fix the differences.
  - Done when: a browser test finishes a session with the keyboard only, from the home page to the next question, and the focus is always visible and never lost.
- [ ] **11.3 Screen reader (F16).** The chat already has a live region. Test it with VoiceOver in Safari on a Mac and on an iPhone: sending, feedback, Stop, an error, the score and a tool call. Announce that the feedback has started and that it is ready, not every word.
  - Done when: a session can be finished with the screen off, and each event is heard once.
- [ ] **11.4 Manual check.** Go through what axe can't see: 400% zoom, text contrast on hover and focus, target size, reduced motion, page titles and headings. Write the results in `docs/accessibility.md`, with known problems.
  - Done when: each point has a result, and each failed point is fixed or listed as a known problem.

### Polish

- [ ] **11.5 Demo.** Record a demo of 60 to 90 seconds: topic, answer, feedback, score, progress and the smart next question. Use no personal data.
  - Done when: the demo plays from the README and is understandable without sound.
- [ ] **11.6 Final README.** Rewrite it for a reader with 2 minutes: what the app does, the demo, a diagram, the main technical decisions with their trade-offs, tests, Web Vitals and accessibility results. Remove old plans.
  - Done when: each claim links to code, a test or a result, and the local setup works from a fresh clone.
- [ ] **11.7 Release check.** Update packages with known security problems, and check all links, the privacy notice and the spec against the app.
  - Done when: a full session works at the public URL on a phone and on a desktop, and `npm audit` shows no high or critical problem in production packages.
