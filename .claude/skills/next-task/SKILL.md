---
name: next-task
description: Do one task from docs/tasks.md, run its check, then open a pull request.
argument-hint: "[task number, for example 1.4]"
disable-model-invocation: true
---

Task: $ARGUMENTS

1. Open `docs/tasks.md`. If no task number is given above, take the first unticked task.
2. Read the parts of `docs/spec.md` that the task needs.
3. Before editing, give a short plan: files to add or change, packages to install, and the main choice with one alternative. Wait for an OK.
4. Update `main`, create the task branch and do only this task.
5. Run the "Done when" check and show the result. If a step needs a person, such as a phone or the Vercel dashboard, say what to check.
6. List each changed file with one line on why it changed. For a config file, explain each option.
7. Tick the task in `docs/tasks.md`. Suggest the commit message and the pull request title, then wait for an OK.
8. Commit, push, open the pull request with the template filled in, give its link, and stop.
