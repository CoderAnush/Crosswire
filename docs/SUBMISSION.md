# Crosswire — Submission Pack

Everything needed to hand in the project. **Fill blanks from what you really built.** Delete any sentence about a feature that does not work. Judges test the app; an untrue claim costs more than a missing feature.

---

## 1. Key dates

| Date | Task |
|---|---|
| 11 Dec | test the installation link |
| 17 Dec | judge rehearsal |
| 18 Dec | record and upload video |
| 19 Dec | submit |
| 20–22 Dec | fixes only |
| **23 Dec, 1:30 am IST** | deadline |

## 2. What the submission needs

| Item | Source | Done |
|---|---|---|
| Installation link | `forge` distribution settings | [ ] |
| Instructions for judges | section 4 | [ ] |
| Public YouTube video under 5 minutes | section 6 | [ ] |
| Category | Apps for Software Teams | [ ] |
| Bonus tracks and materials | section 7 | [ ] |
| How it meets the technology requirement | section 5.3 | [ ] |
| Completed Devpost form | | [ ] |

Read the official Rules page and add anything it requires that is missing here.

## 3. Create the installation link

1. Deploy to production: `forge deploy -e production`
2. Open the Developer Console and select Crosswire.
3. Go to **Distribution controls**, click **Edit**, and choose **Sharing within organization** or **Sharing**. Save. Generating a new link disables the old one.
4. Fill in the required details and copy the installation link.
5. Test it on a site that has never had the app.

Warnings:
- An app with a license in its manifest, or submitted to the Marketplace, **cannot** be shared by installation link.
- Adding modules or scopes later needs the installer to approve again.
- Do not delete or rename the app during judging (5 January to 3 February 2027, per third-party summaries; confirm in the Rules).

## 4. Instructions for judges

> ### Crosswire — setup in about five minutes
>
> **You need:** a Jira and Confluence cloud site where you are a site admin. Teamwork Graph permissions need an organisation admin. Use a test site.
>
> 1. Open the installation link: `________`
> 2. Install on **Jira**. Open the link again and install on **Confluence**.
> 3. In Jira, open **Apps → Crosswire**.
> 4. Press **Load sample data** and confirm. Reading takes about ___ minutes.
> 5. On the Radar, open the top Critical clash. Read both quotes.
> 6. Press **Create follow-up task**.
>
> **Try your own words (this is not scripted):**
>
> 7. In one demo project, create an issue: "We will delete the *invoice export API* next week."
> 8. In another, create: "Our dashboard reads from the *invoice export API*," due in two weeks.
> 9. Wait about a minute and reload the Radar.
>
> **Rovo:** open Rovo chat, choose **Crosswire**, and ask "What could break the Mobile team?"
>
> **MCP (optional):** enable external access under **Apps → Sites → your site → Connected apps**. Connect your AI tool to `https://mcp.atlassian.com/forge/<appId>`. Ask: "If I remove the v1 login endpoint next Monday, who is affected?"
>
> **Limits:** English only. Crosswire reads Jira issues and Confluence pages in watched areas. "No clash found" does not mean a change is safe.
>
> **Help:** `________` (your contact)

## 5. Devpost text

### 5.1 Title and tagline
**Crosswire** — Know when another team's work will break yours.

### 5.2 Story

**Inspiration**

Teams plan separately. A team retires an API, writes it down, and moves on. Another team is building on that same API and never opens that page. The warning existed; it just never reached the people who needed it. Jira shows the links people made. The dangerous dependency is the one nobody linked.

*(If you have lived this yourself, replace this with your own true story. Do not invent one.)*

**What it does**

Crosswire reads work in progress in Jira and Confluence and records what each item removes, changes, needs or delivers. It compares those facts across teams using dated rules. When two plans collide, it shows both original sentences, both owners and the time left, and helps fix it. A Rovo agent answers questions about clashes, and MCP tools let a coding assistant check a change before any code is written.

**How we built it**

- Forge, with UI Kit screens in Jira
- Product event triggers and an asynchronous queue
- Forge LLMs (Claude) to turn text into structured claims, with each claim checked against the exact source words
- A deterministic rule engine, so results are repeatable and testable
- Forge SQL for things, claims and clashes
- Rovo agent and actions, a Forge MCP module, and the Teamwork Graph API
- Permission checks on everything shown

**Challenges we ran into**
*Write after building. Candidates: matching different names for one thing; stopping false warnings from migrations; keeping restricted content hidden.*

**Accomplishments**
*Write after testing, with measured numbers: ___ of 12 planted clashes found, ___ false warnings on 20 cases.*

**What we learned**
*Write after building.*

**What's next**
Reading pull requests, Slack and Teams alerts, writing clashes into the Teamwork Graph, and the same idea for business teams.

### 5.3 How it meets the technology requirement
> Crosswire is built entirely on Atlassian Forge and runs inside Jira. It reads Jira issues and Confluence pages through product events and REST APIs, stores data in Forge SQL, uses Forge LLMs for extraction, provides a Rovo agent and actions, exposes tools through the Forge MCP module, and uses the Teamwork Graph API to find who to talk to. It makes no calls outside Atlassian.

### 5.4 Built with
`forge` · `typescript` · `jira` · `confluence` · `rovo` · `teamwork-graph` · `mcp` · `forge-sql` · `forge-llms`

## 6. Video

**Length:** aim for 3:30; never over 5:00. **Format:** 1080p screen recording with voice. **Language:** English.

### 6.1 Before recording
- [ ] Clean demo site, sample data loaded
- [ ] Light theme, browser zoom 125%
- [ ] Notifications off, bookmarks hidden
- [ ] No real names, emails or company data
- [ ] No tokens or terminal secrets visible
- [ ] AI tool connected and tested

### 6.2 Script

| Time | On screen | Say |
|---|---|---|
| 0:00–0:15 | Two boards side by side | "Payments is about to switch off a login system. Mobile launches on it three days later. Neither team knows." |
| 0:15–0:35 | Title card | "This is Crosswire. It finds work that will collide, before it ships." |
| 0:35–0:55 | The two source items | "Both facts are written down. Nobody linked them, so nothing in Jira connects them." |
| 0:55–1:30 | Type a new sentence in a page and save | "I'll write a new plan now, live." *(wait, cut the delay, show the clash)* |
| 1:30–2:05 | Detail view | "Both sentences, both owners, nine days. One click makes a task." |
| 2:05–2:45 | AI coding tool | "A developer asks to remove the endpoint. The assistant checks with Crosswire and warns them first." |
| 2:45–3:05 | Rovo, then second user | "The same answers in Rovo. And people never see what they can't already open." |
| 3:05–3:20 | "Rejected idea" page, no clash | "A rejected idea raises nothing. It reads meaning, not just words." |
| 3:20–3:35 | Architecture slide | "Built on Forge: Forge LLMs, Forge SQL, Rovo, MCP and Teamwork Graph." |

If you cut waiting time, say so on screen: "(about 1 minute, trimmed)".

### 6.3 Upload
Upload to YouTube, set **Public**, then open the link in a private window to confirm it plays.

## 7. Bonus tracks

| Track | What to show | Materials |
|---|---|---|
| Rovo agent | agent answering and creating a task | manifest `rovo:agent`, `action`; video 2:45 |
| Atlassian MCP | AI tool calling `check-change` | manifest `rovo:mcp`; setup steps |
| Teamwork Graph | "Who to talk to" from graph data | code in `src/graph/people.ts`. Only claim this if real graph data appears |
| Marketplace | listing or review ticket | section 8 |

Claim a track only if its feature works in the production install.

## 8. Marketplace

**Ask first.** Send this to the hackathon manager early:

> Hello. Atlassian's documentation says an app submitted to the Marketplace cannot be shared by installation link. For the Marketplace bonus, may we submit a second copy of the same app to the Marketplace while judges test the original through an installation link? Thank you.

Prepare **[VERIFY the current requirements in the Marketplace documentation]:**
- [ ] vendor profile
- [ ] app name, icon, tagline
- [ ] at least three screenshots
- [ ] description (reuse section 5.2)
- [ ] privacy policy (draft below)
- [ ] security and data handling answers
- [ ] support contact
- [ ] review ticket link saved for Devpost

### 8.1 Privacy policy draft
Review this yourself and make sure each line is true. It is a draft, not legal advice.

> **Crosswire privacy policy** — last updated ________
>
> **Who we are:** ________, contact ________.
>
> **What the app reads:** Jira issues and Confluence pages in the projects and spaces an administrator chooses.
>
> **What it stores:** short quoted sentences, item titles and links, team and account identifiers, and the results of its checks. It does not store full page or issue text.
>
> **Where:** inside Atlassian Forge storage. The app sends no data to other servers.
>
> **AI processing:** item text is processed by Atlassian's Forge LLMs to extract facts.
>
> **Who can see it:** results are shown only to users who can already open the source items.
>
> **Deletion:** when an item is deleted or no longer watched, its stored sentences are removed. Uninstalling removes the app's data according to Atlassian's platform policy.
>
> **Questions or deletion requests:** ________.

### 8.2 Security answers
| Question | Answer |
|---|---|
| External network calls? | None |
| Data stored outside Atlassian? | No |
| Authentication? | Atlassian's own |
| Secrets stored by the app? | None |
| Logging of user content? | No; identifiers and counts only |

## 9. Questions a judge may ask

| Question | Honest answer |
|---|---|
| How is this different from Jira dependencies? | Those must be linked by a person. Crosswire finds unlinked ones from text. |
| How is it different from asking Rovo? | You don't need to know what to ask; it watches continuously and applies dated rules. |
| How accurate is it? | Quote your measured numbers and say the set was small and written by you. |
| What does it miss? | Anything unwritten, outside watched areas, or not expressible as the four actions. |
| What does it cost to run? | Forge LLM usage per item read; unchanged items are not read again. |
| Does it leak restricted content? | Each source is checked as the viewing user. Describe your test. |
| Did you use AI to build it? | Answer truthfully and follow the Rules on this. |

## 10. Final checklist

- [ ] Fresh install from the link works today
- [ ] Sample data produces clashes
- [ ] A judge's own tickets produce a clash
- [ ] No development buttons remain
- [ ] Video is public and under 5 minutes
- [ ] Every claim in the text is true
- [ ] Placeholders (`________`, `<appId>`) are filled
- [ ] Category and bonus tracks selected
- [ ] Submitted, and the confirmation page saved
- [ ] No further production deploys unless fixing a real bug
