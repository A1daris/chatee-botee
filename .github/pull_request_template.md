## What and why

Task:

## How it was checked

<!-- The "Done when" check: command and result. Add a screenshot for a UI change. -->

## Database

<!-- Only for a change in lib/db/, a migration or a query. Delete the section if it doesn't apply. The first two lines are for the author, the boxes are for the person who merges. -->

- What happens to the data that is already saved:
- What could go wrong, and the test for each risk:

Before the merge:

- [ ] Every check is green, also Vercel. GitHub doesn't require that one, but it runs the migration.
- [ ] New SQL files only create or add. No `DROP`, `RENAME`, `TRUNCATE`, `DELETE FROM` or `ALTER COLUMN`.
- [ ] The AI review is for the last commit and has no open "Must fix".
- [ ] On the preview, a refresh keeps the chat, and its link shows the 404 page in a second browser (from task 4.9).
- [ ] If the pull request has a migration and real sessions are saved (from task 4.7): there is a new snapshot in Neon.

## Notes

<!-- Choices, limits or follow-up work. Delete if empty. -->
