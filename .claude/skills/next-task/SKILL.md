---
name: next-task
description: Do one task from docs/tasks.md, open a pull request and get its checks green.
argument-hint: "[task number, for example 1.4]"
disable-model-invocation: true
---

Task: $ARGUMENTS

1. Open `docs/tasks.md`. If no task number is given above, take the first unticked task.
2. Read the parts of `docs/spec.md` that the task needs.
3. Before editing, give a short plan: files to add or change, packages to install, and the main choice with one alternative. If the task touches the database, also list what could go wrong with saved data, and the test for each risk. Wait for an OK.
4. Update `main`, create the task branch and do only this task.
5. Run the "Done when" check and show the result. If a step needs a person, such as a phone or the Vercel dashboard, say what to check.
6. List each changed file with one line on why it changed. For a config file, explain each option.
7. Tick the task in `docs/tasks.md`. Commit, push and open the pull request with the template filled in. The OK from step 3 covers this. If the work no longer matches that plan, stop and ask first.
8. Wait for the checks with `gh pr checks --watch`. Fix what fails. If the AI review workflow left a comment, fix each "Must fix", or say in the pull request why it is wrong. After three tries, stop and explain the problem.
9. Give the link, the result of each check and a short list of what the person should try on the Vercel preview. Then stop.
