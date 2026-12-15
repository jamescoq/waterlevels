# Design: scrape from the owner's computer

## Decisions

### 1. One command that works in its own checkout

`pnpm scrape:local` keeps a detached worktree of `origin/data` in `data/` (git-ignored), so it never changes the branch or files the owner is working on. It refuses to start when `data/` is something else or has uncommitted changes. When the scrape or the push fails it returns the checkout to where it started, so the command can simply be run again. It starts `deploy.yml` with `gh`, because a push to `data` starts no workflow.

### 2. A failed source does not remove collected values

Two places lose them today:

- **Same day:** the second run overwrites the file. `mergeSameDay` keeps a source that the new run lacks and the stored snapshot has, and adds a warning. Snapshots still hold only parsed values.
- **Next day:** the new snapshot records the source as failed. GitHub's runs often start after midnight Prague time, so this is the usual case. `buildLatest` therefore picks a snapshot per source: the newest one that has it, if fetched in the last 36 hours, otherwise the latest. The snapshot itself keeps the failure, so alerts still work.

36 hours is the limit the site already uses for old measurements, and each station is still checked against its own measurement time. The card shows that time.

Alternative: carry values over only from local runs. Rejected because a snapshot does not record where it was made, and a GitHub outage of one day hides current values in the same way.

### 3. Povodí Ohře only in local runs

`collectLocally` marks a pause that holds only for GitHub's runners. Povodí Ohře's helpdesk answered the owner that the block on automated requests is intentional, warned about rate limits and recommended a browser User-Agent. From a Czech connection the portal answers the project's own User-Agent, so nothing is imitated or solved. A run sends it no request when the day's snapshot already has it. If it answers with a challenge, the source is recorded as failed.

## Risks

- A push from GitHub during a local run, or the other way round, rejects the later push. The local command says so and can be run again; a rejected GitHub run emails the owner.
- A dry run stores nothing, so a real run after it asks Povodí Ohře again.
