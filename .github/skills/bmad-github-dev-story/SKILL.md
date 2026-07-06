---
name: bmad-github-dev-story
description: Implement doc-classifier BMAD stories from GitHub issues in a GitHub-first workflow. Use when the user asks to implement, continue, verify, or prepare a PR for a GitHub story issue where GitHub is the operational source of truth for AC, DoD, DoR, active status, branch, comments, and PR linkage, while BMAD local artifacts provide product context and traceability.
---

# BMAD GitHub Dev Story

## Operating Rule

For doc-classifier story issues, treat GitHub as the operational source of truth for AC, DoD, DoR, active status, comments, and PR linkage. Treat BMAD local artifacts as design context, generation history, and traceability that may lag until back-sync.

Use this skill for implementation. Use `monorepo-github-flow` for branch, commit, issue, and PR mechanics. If both skills apply, this skill decides what to implement and how to verify it; `monorepo-github-flow` decides how to name branches, write commits, fill templates, keep GitHub-facing content in English, and link the PR.

Resume existing work before creating anything. An issue number identifies a work
stream, not permission to create a new branch or PR. GitHub issue links, PR
development links, PR head branches, comments, and remote branches must be
resolved before any GitHub or Git mutation.

## Source Priority

Load context in this order:

1. GitHub issue URL or issue number.
2. Normalized issue context extracted from the issue.
3. BMAD Source linked from the issue.
4. Epic, architecture, or PRD docs only when needed.
5. Current application code and tests.

Do not block on stale local `status: backlog`, `DC-sprint-status.yaml`, or frontmatter if GitHub shows the issue is ready. Treat local status mismatches as sync hygiene issues, not implementation blockers.

For this skill, GitHub may supersede the BMAD story artifact as the execution source of truth even when that artifact exists and was the original generator. That source supersession changes what to implement, not which BMAD implementation flow to use.

## Application Repository Preflight

Before resolving or implementing a GitHub story:

- Run `git rev-parse --show-toplevel` and treat that path as the active repository root for implementation work.
- Verify the active root is the doc-classifier app repository before reading code or concluding files are missing. App-repository markers include `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/`, application source directories, and `docs/WORKFLOW.md`.
- If the active root is a specs/BMAD repository but the user references an app path, IDE tab, or repo name, check whether a sibling app repository exists under the active root's parent directory.
- If exactly one sibling repository matches the app path or repo name, use that repository for app code, tests, GitHub templates, branch, commit, and PR work.
- If multiple candidate repositories match, stop and ask the user for the intended app repository root.

## BMAD Skill Source Resolution

Keep two roots distinct for the rest of the workflow:

- `implementation_root`: the doc-classifier application repository where code, tests, Git, branches, and PR work happen.
- `bmad_skill_root`: the repository or installed skill source that provides BMAD workflow definitions, customization files, and `_bmad/scripts`.

Do not assume both roots are the same repository.

When post-implementation BMAD workflows are needed, resolve `bmad_skill_root` explicitly before concluding that review automation is unavailable:

1. If the current workspace already contains the installed BMAD skills and `_bmad/scripts/resolve_customization.py`, use that location as `bmad_skill_root`.
2. Otherwise, if `implementation_root` has no `_bmad/` directory, look for exactly one sibling repository that contains both:
   - `.agents/skills/bmad-code-review/SKILL.md`
   - `_bmad/scripts/resolve_customization.py`
3. If exactly one candidate exists, use it as `bmad_skill_root`.
4. If multiple plausible BMAD roots exist, stop and ask the user which one should drive the review workflow.
5. If no BMAD root exists, continue with the base skill instructions that are available in the session and state that custom BMAD overrides could not be loaded.

Critical rule: `implementation_root` remains the target under review. `bmad_skill_root` is only the source of workflow instructions, customization, and review discipline.

When a delegated BMAD flow loads additional skills, helper prompts, or scripts later in its execution, keep the same split:

- execution happens against `implementation_root`;
- workflow definitions, customizations, and BMAD helper assets come from `bmad_skill_root`;
- GitHub issue/story data remains the authoritative execution source whenever a later step tries to reload or infer scope from a local BMAD artifact.

## Issue Resolver

Before editing code, create a short normalized issue context in the working notes:

```text
repository:
issue:
story_id:
title:
state:
labels:
bmad_source:
suggested_branch:
prerequisites:
acceptance_criteria:
definition_of_ready:
definition_of_done:
implementation_notes:
linked_pr:
linked_pr_state:
linked_pr_head:
local_branch:
remote_branch:
resume_decision:
```

Extract `story_id` from titles like `[2.5] Logout Use Case`. Extract `bmad_source` from the `BMAD Source` field. Use the suggested branch from the issue when present; otherwise derive `feature/DC-<issue-number>-<short-slug>`.

If AC or DoD are missing from GitHub, stop and ask the user before implementation. Use BMAD Source only to draft a clarification or proposed issue update, never as an implicit replacement for the GitHub contract. If BMAD Source is missing but the GitHub issue has enough AC and DoD, continue and note the traceability gap.

## Existing Work Resolution Gate

Complete this gate before editing code, changing branches, creating commits, or
creating/updating GitHub resources:

1. Read the issue body, comments, timeline/development links, and linked PRs.
2. Resolve every PR that closes, implements, or is explicitly linked to the
   issue. Inspect its state and head branch; do not infer PR absence from the
   local worktree, reflog, or issue body alone.
3. Check whether the PR head branch and the issue's `Suggested Branch` exist
   locally or on the remote.
4. Record one `resume_decision` using this precedence:
   - open PR: resume its head branch and existing PR;
   - no open PR but an existing matching remote/local branch: resume that branch;
   - closed-unmerged PR: stop and ask whether to reopen it or start replacement
     work;
   - merged PR: if the issue is still open, stop and reconcile the inconsistent
     state; genuinely new scope requires a new issue;
   - issue only: use or create the suggested/derived branch.

The linked open PR head branch overrides stale `Suggested Branch` guidance.
Never create a replacement issue, parallel branch, or duplicate PR to make the
local state look cleaner.

## Implementation Workflow

1. Confirm the issue is open or explicitly requested despite being closed.
2. Verify DoR and prerequisites from GitHub first, then code reality.
3. Complete the Existing Work Resolution Gate and report the selected existing
   issue, branch, and PR before mutation.
4. Resume the selected branch/PR, or create the suggested branch only when the
   gate proves no resumable work exists and the user authorized implementation.
5. Choose the base BMAD execution flow:
   - prefer `bmad-dev-story` when the GitHub issue can be mapped cleanly onto the normal story-driven execution discipline, even if the BMAD artifact is stale and is not the authoritative source anymore;
   - use `bmad-quick-dev` mainly when there is no BMAD story artifact at all, such as non-BMAD contributions, simple out-of-band work, or small changes that should still follow BMAD engineering discipline without relying on story artifacts.
6. After the GitHub-first resolver is complete, execute the selected base flow for implementation, testing, completion discipline, and review handoff rather than inventing a bespoke implementation flow in this skill.
7. If the BMAD artifact and GitHub issue diverge, keep the BMAD flow structure but substitute the GitHub issue AC, DoD, and implementation notes as the authoritative execution contract.
8. Inspect the affected code and nearby tests before planning edits.
9. Implement only the issue scope, preserving existing architecture and patterns.
10. Add or update tests that prove the AC and important edge cases.
11. Run the smallest meaningful verification first, then broader tests when risk warrants.
12. Compare the final diff against every AC and DoD item.
13. Update the existing PR when one was resolved. Otherwise prepare PR-ready
    notes with summary, tests run, risks, and `Closes #<issue-number>`; create a
    PR only when the user's request authorizes creation.

## Architecture Drift Guardrail

Before adding new backend patterns, scan nearby code and recent PR risk notes for
existing drift. Do not introduce new ad hoc env resolvers, runtime policy
constants, duplicated regexes, or broad unknown-input guards when a centralized
config/validation path already exists or is clearly due. If the story must keep
the current pattern for scope reasons, call that out in `Risks / Points to watch`
and link or recommend a follow-up issue.

Prefer:

- typed NestJS configuration for runtime tunables, secrets, TTLs, thresholds,
  limits, and provider options;
- local or shared schema/type-guard helpers that return predicates when they
  narrow unknown data;
- explicit follow-up issues for temporary compromises documented in ADRs or PR
  risk sections.

Follow-up debt does not authorize automatic issue creation. Search open and
closed issues first, link a matching issue when one exists, and otherwise draft
the proposed follow-up for explicit user approval before creating it.

When writing final PR body content, keep GitHub references as plain text rather than inline code. Do not wrap issue numbers, PR numbers, branch names, closing keywords, or `Related Work` values in backticks, because that disables GitHub autolinking.

Keep the `bmad-dev-story` discipline even when using the more flexible `bmad-quick-dev` mental model: proceed sequentially, avoid scope creep, update tests with code, verify all AC, and leave a clear implementation status.

## BMAD Skill Compatibility

This skill does not replace `bmad-dev-story` or `bmad-quick-dev`. It is a GitHub-first orchestration layer that resolves the executable contract from GitHub, then hands execution to one of those standard BMAD implementation flows.

Important distinction:

- GitHub can supersede the BMAD artifact as the current source of implementation truth.
- GitHub does not supersede the BMAD execution flow unless the user explicitly asks for a different workflow.
- In other words: source supersession is intended; flow supersession is not.

Delegation rule:

- use `bmad-dev-story` when the work still fits the normal ordered story execution model, even if the linked BMAD story artifact is stale and GitHub has become the authoritative contract;
- use `bmad-quick-dev` mainly when there is no BMAD artifact path to rely on, especially for non-BMAD contributions, simple GitHub-first work, or small changes outside the BMAD project/story pipeline;
- do not improvise a third custom implementation flow unless the user explicitly asks for one.

The job of this custom skill is limited to:

- GitHub-first issue and branch/PR resolution;
- reconciliation between GitHub contract and BMAD context;
- replacing stale BMAD artifact content with GitHub issue truth when they differ;
- choosing which standard BMAD implementation flow should run;
- ensuring the selected BMAD review sub-skills are still invoked against the application repository.

Never let `bmad-dev-story`, local story frontmatter, `DC-sprint-status.yaml`, or any BMAD artifact override the GitHub issue contract for AC, DoD, DoR, active status, branch, or completion. If a local BMAD artifact disagrees with GitHub, continue from GitHub and record the mismatch as a sync or documentation follow-up.

When the selected path is `bmad-dev-story`, this GitHub-first rule propagates to the entire downstream flow:

- every later skill invoked by that flow must operate on `implementation_root`;
- every later skill that needs acceptance context, task context, or completion context must prefer the GitHub issue/story over local BMAD artifact contents;
- if a helper script, Python utility, or downstream BMAD step tries to read physical BMAD artifacts from the BMAD project for execution scope, treat those files as secondary context only unless the GitHub issue is missing the needed information;
- do not let downstream automation silently revert from GitHub-first back to artifact-first behavior.

After implementation, preserve the review chain expected by the selected BMAD base flow. Use `bmad-code-review` for the acceptance-focused review pass, and preserve any fallback or adversarial review behavior normally expected by the delegated BMAD flow. The acceptance contract for review is the GitHub issue AC and DoD, not stale local frontmatter.

When invoking `bmad-code-review` or `bmad-review-adversarial-general` from this workflow:

- load the skill instructions and customizations from `bmad_skill_root`;
- review the diff, changed files, tests, and acceptance evidence from `implementation_root`;
- keep the GitHub issue AC and DoD as the review contract;
- do not skip review merely because `implementation_root` does not contain `_bmad/` or local BMAD customization files.

If `bmad-code-review` cannot be run with the resolved BMAD source, run `bmad-review-adversarial-general` as the fallback critical pass only when that matches the delegated BMAD flow's expected fallback behavior, and report the limitation clearly.

## Sync And Traceability Rules

Always reference the issue in the PR body with `Closes #<issue-number>` when the PR completes the story. Do not put closing keywords in commits.

Treat the backticked forms in this skill as instruction examples only. In emitted PR content, write `Closes #123`, `Related to #456`, and similar references without backticks.

Do not manually edit generated BMAD metadata unless the user explicitly asks or the sync script requires it:

- `github_issue`
- `epic_github_issue`
- `suggested_branch`
- back-synced `status: done`

If GitHub and BMAD disagree:

1. Prefer GitHub for active implementation.
2. Check whether `sync/state.json` or the back-sync workflow explains the lag.
3. Use dry-run reconciliation before applying local metadata updates.
4. Do not import GitHub issue bodies back into BMAD unless explicitly requested.

During implementation, change AC in GitHub if the contract needs to change. Note substantial AC changes in the PR and decide later whether BMAD Source needs a product documentation update.

## Stop Conditions

Stop and ask the user when:

- no GitHub issue can be identified;
- GitHub lacks AC or DoD, even if BMAD Source contains candidate acceptance details;
- prerequisites are clearly unmet and cannot be satisfied within the issue scope;
- the worktree contains unrelated conflicting edits that make the implementation unsafe;
- the issue asks for a destructive migration, data loss, or security-sensitive change without enough acceptance detail.
- a linked PR is closed-unmerged, or a merged PR conflicts with the issue's
  active state, and the intended continuation cannot be determined safely;
- multiple plausible PRs or branches exist and GitHub does not identify a
  single active work stream.

## Completion Checklist

Before final response or PR creation, confirm:

- GitHub issue AC and DoD are satisfied or explicitly called out as incomplete.
- Tests were added or updated where the implementation risk warrants it.
- Relevant tests were run, or skipped with a concrete reason.
- Local BMAD status mismatches were treated as non-blocking sync issues.
- PR notes include summary, verification, and `Closes #<issue-number>`.
- Branch, commit, PR formatting, and GitHub-facing language follow `monorepo-github-flow`.
- Final PR body preserves GitHub autolinking by leaving issue/PR references, branch names, and `Related Work` values unquoted and without backticks.
- Existing issue/PR/branch resolution is recorded, and no duplicate resource
  was created.
- Any new follow-up issue was searched for first and explicitly authorized by
  the user.
- Post-implementation review was launched from `bmad_skill_root` against
  `implementation_root`, or a concrete limitation was reported.
- Any delegated BMAD skills or helper scripts ran in the correct project
  repository and preserved GitHub-first source priority throughout the flow.
