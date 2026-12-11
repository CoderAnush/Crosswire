# Crosswire Implementation Plan (build prompts)

**Goal:** A Forge app that finds cross-team clashes in in-progress Jira and Confluence work and shows the evidence.

**Architecture:** Product events put item IDs on a queue. A consumer turns text into claims with Forge LLM, and pure rules match them. Screens, Rovo and MCP all read through one permission filter.

**Tech stack:** Forge, TypeScript, UI Kit, Forge SQL, `@forge/events`, `@forge/llm`, Vitest.

**Spec:** `docs/idea.md` and `docs/ARCHITECTURE.md`.

## Global constraints
- `CLAUDE.md` applies to every prompt.
- Node 22.x or 24.x LTS. The minimums 22.23.4 and 24.22.1 are this project's own, unconfirmed by Atlassian. [VERIFY]
- UI functions run at most 25 s; actions 55 s.
- English only. No pull request or Slack reading.

## Review focus
1. A user without access to a source sees nothing from it (prompts 8, 11).
2. Empty or very large item bodies do not break the reader (prompt 4).
3. The same event twice creates no duplicates (prompt 7).
4. "Not a clash" survives later edits (prompt 7).
5. A fresh install explains what to do (prompt 14).

## How to use this file
1. Paste one prompt.
2. Let the assistant finish, then do the **Check** yourself.
3. If it passes, commit, then move on.
4. If it fails, paste the **If it fails** prompt with the exact error.

| # | Prompt | Target day | Can be cut? |
|---|---|---|---|
| 1 | Skeleton and AI check | 11 Dec | no |
| 2 | Sharing check | 11 Dec | no |
| 3 | Matching rules | 12 Dec | no |
| 4 | Extraction | 12 Dec | no |
| 5 | Accuracy gate | 12 Dec | no |
| 6 | Database | 13 Dec | no |
| 7 | Pipeline | 13 Dec | no |
| 8 | Radar, detail, permissions | 14 Dec | no |
| 9 | Issue panel | 14 Dec | no |
| 10 | Follow-up task | 14 Dec | yes |
| 11 | Rovo agent | 15 Dec | no |
| 12 | MCP | 15 Dec | no |
| 13 | Teamwork Graph | 15 Dec | yes |
| 14 | Setup, scan, settings | 16 Dec | no |
| 15 | Sample data | 16 Dec | no |
| 16 | Things page | 16 Dec | yes |
| 17 | Hardening | 17 Dec | no |

### A prompt to start each new chat
```
Read CLAUDE.md, docs/idea.md and docs/ARCHITECTURE.md. Look at the code and the
git log, and tell me in five lines what is built and what is next. Do not
change anything yet.
```

### A prompt for errors
```
This failed. Here is the exact output:
<paste>
Do not change code yet. Explain the cause in simple words, say how you will
confirm it, and then propose the smallest fix.
```

---

## Prompt 1: skeleton and AI check
**Files:** `manifest.yml`, `src/index.ts`, `src/types.ts`, `src/config.ts`, `src/frontend/global.tsx`, `src/resolvers/index.ts`

```
Read CLAUDE.md, docs/idea.md and docs/ARCHITECTURE.md.
Task: turn this Forge app into the Crosswire skeleton.
1. TypeScript strict, Vitest, an `npm test` script, .gitignore, git init.
2. Create src/types.ts and src/config.ts exactly as in ARCHITECTURE sections 4 and 5.
3. Keep one jira:globalPage titled "Crosswire" with UI Kit.
4. Add the llm module (family claude).
5. Add a temporary "Test AI" button that calls list() and one chat() with
   claude-haiku-5-5 and shows the reply and token usage. Do not send temperature.
Check current Forge docs first. Run forge lint, add reported scopes, deploy,
install on my test site. Explain in simple words what you changed.
```
**Check:** the page shows a reply and token counts.
**If it fails:** billing or access messages mean Forge LLM is not enabled for the site; paste them in full.

## Prompt 2: sharing check
**Files:** `manifest.yml`, `src/actions/index.ts`

```
Read CLAUDE.md and docs/idea.md sections 16, 17 and 27.
Add minimal stubs to test installation: one read-only action, a rovo:agent using it,
a rovo:mcp module exposing it, app.rovo metadata in the form the current docs require,
the sql module, read:graph scopes, and Confluence read scopes. Deploy to production.
Then give me the exact clicks to create an installation link and install it on a second
site, for both Jira and Confluence.
```
**Check:** a second free site installs from the link.
**If it fails:** ask which single module blocks sharing, and remove only that one. Tell me before continuing, because a prize track may be affected.

## Prompt 3: matching rules
**Files:** `src/match/{alias,rules,fingerprint,plan,explain}.ts`, `test/*`

```
Read CLAUDE.md and docs/EXTRACTION_AND_MATCHING.md sections 7 to 11, and
docs/TEST_CASES.md section 2. First add the test files from TEST_CASES, run them and
show me they fail. Then add the reference code and run them again. Write the
plan.test.ts cases listed in 2.5. src/match must import nothing from Forge.
```
**Check:** `npm test` passes.

## Prompt 4: extraction
**Files:** `src/extract/*.ts`, `test/validate.test.ts`

```
Read docs/EXTRACTION_AND_MATCHING.md sections 2 to 6. Add validate.test.ts, then
validate.ts and toText.ts from the reference code. Write prompt.ts with the system
prompt, user message and tool definition. Write extract.ts: chunking, the model call,
safe parsing and validation. Check the @forge/llm reference for the exact tool and
tool_choice shapes. An empty body returns [] without calling the model.
```
**Check:** `npm test` passes.

## Prompt 5: accuracy gate
**Files:** `src/dev/accuracy.ts`, `test/cases/cases.json`

```
Read docs/TEST_CASES.md section 3. Put the 20 cases in cases.json. @forge/llm runs only
inside Forge, so add a development-only "Run accuracy test" button that queues a job
(timeout 900 s) which runs every case with today = 2027-01-01 and shows, per case,
expected, found and pass or fail, plus totals: real clashes found out of 12, false
clashes, claims dropped for bad quotes, and tokens. Resolve Things in memory for this
test, using aliasKey. Do not edit the cases or put their wording into the prompt.
```
**Check:** at least 9 of 12 and at most 2 false.
**If it fails:** use the table in EXTRACTION_AND_MATCHING section 14.1, changing one thing per run. **Bring me the results.** Do not continue past this gate without them.

## Prompt 6: database
**Files:** `src/migrations.ts`, `src/data/*.ts`

```
Read docs/DATA_MODEL.md. Add the migrations in the order shown, the consumer that runs
them, and the data functions listed in ARCHITECTURE 7.5 with the queries in DATA_MODEL
section 6. Check current @forge/sql method names first. Add a development-only
"Run migrations" button that shows the applied list.
```
**Check:** all 13 migrations are listed.

## Prompt 7: pipeline
**Files:** `src/triggers.ts`, `src/consumer.ts`, `src/source/*.ts`

```
Read CLAUDE.md, ARCHITECTURE sections 6, 7 and 10, and DATA_MODEL sections 6 and 7.
Build the trigger, the queue and the consumer exactly as the 6.2 and 6.3 steps describe.
Check the current docs for Confluence page created and deleted event names. Until the
settings screen exists, watch every project and space on this development site, behind
one clearly named constant that prompt 14 removes.
```
**Check:** create the C1 pair in two projects; a clash row exists within two minutes. Saving again changes nothing.

## Prompt 8: radar, detail and permissions
**Files:** `src/access/*`, `src/service/clashView.ts`, `src/resolvers/index.ts`, `src/frontend/**`

```
Read docs/UI_SPEC.md sections 1 to 7 and ARCHITECTURE sections 6.4, 7.6, 7.7, 8 and 13.
Write test/clashView.test.ts first (see TEST_CASES 2.6). Then build canSee, buildViews,
the resolvers getRadar, getClash and setVerdict, the Radar table, the detail view and the
verdict actions. Hidden content must not be sent to the browser at all. Remove the
"Test AI" button.
```
**Check:** resolve a clash. With a second user who cannot see one project, no text from it appears, including in the network tab.

## Prompt 9: issue panel
**Files:** `src/frontend/panel.tsx`, `manifest.yml`
```
Read docs/UI_SPEC.md section 8. Add jira:issuePanel and the getPanel resolver. Take the
issue ID from the Forge context, not from the payload. Use buildViews.
```
**Check:** both C1 items show the clash, with the correct "Your words" side.

## Prompt 10: follow-up task
**Files:** `src/service/followup.ts`, `src/resolvers/index.ts`
```
Add createFollowup(clashId). Create the Task as the current user, setting the issue
property crosswire.followup in the same create request. Include the explanation, the
quotes the user may see, and links. Store followup_key so a second press returns the
same task. The reader must skip items with that property.
```
**Check:** one task, no new clash from it.

## Prompt 11: Rovo agent
**Files:** `src/service/checkChange.ts`, `src/actions/index.ts`, `prompts/crosswire.md`
```
Read docs/idea.md section 15, EXTRACTION_AND_MATCHING section 12 and UI_SPEC section 11.
Replace the stubs with the five actions. checkChange saves nothing and never creates a
Thing. All results pass through buildViews or canSee, including similar-name suggestions.
Validate every input.
```
**Check:** ask "I want to remove the v1 login endpoint on 10 January. Is that safe?" It names the Mobile item.

## Prompt 12: MCP
**Files:** `manifest.yml`, `docs/SUBMISSION.md`
```
Read docs/idea.md section 16. Expose only check-change, list-clashes and get-clash through
rovo:mcp, with descriptions a coding assistant can understand. Tell me how to enable
external access and connect my AI tool, and write the steps into docs/SUBMISSION.md.
```
**Check:** your AI tool gives the same answer as prompt 11.

## Prompt 13: Teamwork Graph
**Files:** `src/graph/people.ts`
```
Read docs/idea.md section 17 and the current Teamwork Graph docs. Using only curated or
documented queries, find the owner's team and close collaborators, called as the user.
Show me one raw result so we can confirm it. Fall back to Jira team field, project lead,
then reporter. The function never throws.
```
**Check:** "Who to talk to" shows people and the screen still works if the graph is empty.

## Prompt 14: setup, scan and settings
**Files:** `src/data/settings.ts`, `src/service/scan.ts`, `src/frontend/**`
```
Read UI_SPEC sections 5, 6.3 and 10. Add settings, the first-run screen, startScan with
progress using the counters table, and the daily limit. Remove the watch-everything
constant from prompt 7. Push at most 50 messages per push. Check admin on the server.
```
**Check:** a fresh install explains itself; a scan finishes with a correct count.

## Prompt 15: sample data
**Files:** `src/seed/sampleData.ts`
```
Read docs/idea.md section 23. Add "Load sample data" with dates between today+10 and today+25,
including the "rejected idea" page that must cause nothing. If creating projects is not
permitted, let the admin pick four existing ones. Running it twice must not duplicate.
Queue the work; do not do it inside a resolver.
```
**Check:** on a clean site, four clashes appear within five minutes and none for the rejected idea.

## Prompt 16: Things page
**Files:** `src/service/things.ts`, `src/frontend/things/*`
```
Read UI_SPEC section 9 and DATA_MODEL section 8. Add listThings and mergeThings with the
visibility rule, then re-run matching after a merge.
```
**Check:** merging two names creates the expected clash.

## Prompt 17: hardening
```
Review the whole app against CLAUDE.md, the Review focus above, TEST_CASES sections 5 to
7 and the states in UI_SPEC. List problems first, most serious first. Then fix them one
at a time. Remove development-only buttons. Add no features.
```
**Check:** reinstall from the link on a clean site and follow `docs/SUBMISSION.md` exactly.

---

## After the prompts (18–19 December)
```
Read docs/SUBMISSION.md and the code. Check every claim in the Devpost text against what
actually works. List any sentence that is not true. Do not rewrite it to sound better.
```
Then record the video, upload it as public, and submit by **19 December**, keeping 20–22 December free.
