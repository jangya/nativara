# Nativara Context and Task Workflow

## Goal

Keep implementation context accurate and inexpensive while multiple Codex threads work on one repository over the hackathon.

## Repository rule

Use one implementation directory and one Git repository for the entire product. Do not create a new project directory for each action item.

```text
Github/
  nativara/                  # One repository; all implementation tasks happen here.
```

Create another directory only when intentionally using a Git worktree for parallel, isolated work. Sequential tasks stay in `nativara/`.

## Persistent context hierarchy

```text
AGENTS.md                    # Short durable rules, commands, boundaries
docs/project-map.md          # Package purpose and important entry points
tasks/plan.md                # Approved architecture and acceptance criteria
tasks/todo.md                # Current progress and checkpoint status
docs/decisions/*.md          # Only decisions whose rationale must survive
source/tests                 # Read selectively for the active task
```

Keep `AGENTS.md` under roughly 150 lines. It should contain:

- Product purpose and MVP boundary.
- TypeScript, Next.js, MongoDB, Railway, MCP Apps, and package-boundary rules.
- Exact install, dev, lint, typecheck, test, build, and verification commands.
- Security rules: no secrets, read-only publication, untrusted external data, no arbitrary URLs or generated code.
- Workflow rules: tests first for behavior, small changes, update `tasks/todo.md`, stop at checkpoints.

Do not paste the full product brief into `AGENTS.md`. Link to `tasks/plan.md` and load only the relevant task section.

## Thread strategy

Use a fresh Codex thread for each major task, not each tiny edit:

```text
Thread 1: Repository bootstrap + Task 1
Thread 2: Task 2 — core contract
Thread 3: Task 3 — OpenAPI normalization
Thread 4: Checkpoint A review
Thread 5: Task 4 — template analyzer
...
```

Start a separate checkpoint-review thread because it benefits from fresh context and should challenge assumptions made during implementation.

Within one task, keep the same thread through test failures and fixes. Starting a new thread for every error discards useful debugging context.

## Task-start prompt template

```text
PROJECT: Nativara
REPOSITORY: <absolute path>/nativara
TASK: Implement Task N — <title> from tasks/plan.md.

READ FIRST:
- AGENTS.md
- The Task N and current checkpoint sections in tasks/plan.md
- tasks/todo.md
- Only the source/test files relevant to Task N

CONSTRAINTS:
- Do not start later tasks.
- Follow the approved package boundaries.
- Add or update tests before changing behavior.
- Run the task verification commands and workspace checks.
- Update tasks/todo.md with evidence.
- Stop at the specified checkpoint.

DELIVERABLE:
- Implement Task N.
- Report changed files, verification evidence, and unresolved risks.
```

Do not paste the entire original project description into each thread. The repo documents are the source of truth.

## End-of-task handoff

Before ending a task thread:

1. Run its targeted verification command.
2. Run workspace lint, typecheck, tests, and build when risk warrants it.
3. Update `tasks/todo.md` with the completed checkbox and evidence link or command.
4. Update `docs/project-map.md` only if package responsibilities or entry points changed.
5. Commit one logical, verified increment.
6. Leave a short handoff containing:
   - completed task and commit hash;
   - verification commands/results;
   - files the next task should read;
   - known risks or intentional omissions.

## Git strategy for the hackathon

Work directly on short-lived branches only when a task is risky or parallel. Otherwise use `main` with small verified commits because the project is solo and time-boxed.

Suggested commits:

```text
chore: bootstrap nativara workspace
feat: define protocol-independent interface contract
feat: normalize OpenAPI operation catalog
feat: add deterministic Open-Meteo analysis template
```

Never combine unrelated cleanup with a task commit. Never commit `.env`, credentials, `.next`, coverage output, or MongoDB data.

## Token-management rules

- Prefer file paths and line-specific reads over pasting file contents into prompts.
- Read one comparable implementation pattern, not every file in a package.
- Keep command output scoped: targeted tests first; full suite at checkpoints.
- Summarize repeated failures rather than carrying full logs forward.
- Start fresh threads at package/phase boundaries or when conversation context becomes stale.
- Do not use subagents for sequential foundation tasks. Consider parallel agents only after shared contracts are frozen at Checkpoint A.
- Keep external documentation links in the plan; fetch only the page needed by the active task.

## Immediate next action

After the product name is confirmed:

1. Create `Github/nativara/` and initialize Git with `main`.
2. Copy `tasks/plan.md`, `tasks/todo.md`, and this file into the repository.
3. Add `AGENTS.md`, `.gitignore`, `README.md`, and `docs/project-map.md` before application code.
4. Commit the planning baseline.
5. Start a fresh Codex thread using the task-start template for repository bootstrap and Task 1.
