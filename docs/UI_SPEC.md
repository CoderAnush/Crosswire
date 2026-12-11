# Crosswire — UI Specification

Every screen, state, button and word. The product reasons are in `docs/idea.md` section 8; the data each screen needs is in `ARCHITECTURE.md` section 8.

All UI is **Forge UI Kit** (`@forge/react`). Component and prop names below must be checked against the current UI Kit documentation before use. **[VERIFY]**

---

## 1. Design rules

1. **Answer first.** The most urgent clash is visible without scrolling.
2. **Evidence before explanation.** People trust their colleagues' own words.
3. **One primary button per screen.**
4. **Never colour alone.** Severity always has a word.
5. **No jargon.** Say "needs", not "dependency edge".
6. **No dead ends.** Every empty and error state offers a next action.
7. **Never blame.** "These plans clash", not "Payments broke this".
8. **Calm.** No exclamation marks and no alarming language.

## 2. Voice and words

| Use | Avoid |
|---|---|
| clash | conflict, violation, collision (in UI) |
| thing, or its kind: API, table | entity, artefact |
| needs | depends on (in tables) |
| read | ingested, indexed, scanned item |
| not a clash | false positive |
| team | project key (unless that is the team's only name) |

Dates show as `12 Jan 2027`. Days show as `9 days`, `1 day`, `Today`, `3 days overdue`, `No date`.

## 3. Navigation

```
Jira → Apps → Crosswire
        ├─ Radar (default)
        │    └─ Clash detail  ← Radar
        ├─ Things
        └─ Settings

Jira issue → Crosswire panel → "Open radar"
```

The global page has one entry point and uses `Tabs`. The detail view is a state inside the Radar tab, not a separate page.

## 4. Shared components

| Component | File | Purpose |
|---|---|---|
| `SeverityLozenge` | `shared/SeverityLozenge.tsx` | coloured word |
| `DaysLeft` | `shared/DaysLeft.tsx` | formats days |
| `EvidenceCard` | `shared/EvidenceCard.tsx` | one side of a clash |
| `PageState` | `shared/PageState.tsx` | loading, empty, error |
| `useInvoke` | `shared/useInvoke.ts` | call a resolver with loading and error |

### 4.1 SeverityLozenge

| Severity | Word | Appearance |
|---|---|---|
| critical | Critical | `danger` |
| warning | Warning | `warning` |
| watch | Watch | `information` |

### 4.2 useInvoke

```tsx
export function useInvoke<T>(name: string, payload?: object) {
  const [state, setState] = useState<{ loading: boolean; data?: T; code?: string }>({ loading: true });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const res: any = await invoke(name, payload);
      setState(res.ok ? { loading: false, data: res.data } : { loading: false, code: res.code });
    } catch {
      setState({ loading: false, code: 'error' });
    }
  }, [name, JSON.stringify(payload)]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
```

### 4.3 EvidenceCard

```
┌──────────────────────────────┐
│ PAYMENTS · removes · 12 Jan  │
│ “We will switch off the v1   │
│  login endpoint on 12        │
│  January.”                   │
│ Auth platform cleanup ↗      │
│ Owner: Arun                  │
└──────────────────────────────┘
```
Hidden version:
```
┌──────────────────────────────┐
│ Restricted                   │
│ A restricted item also uses  │
│ this. Ask your admin.        │
└──────────────────────────────┘
```
The owner is shown with the `User` component from an account ID.

## 5. First-run screen

Shown on the Radar tab when `setupNeeded` is true (nothing watched and nothing read).

```
Find work that will collide before it ships

Crosswire reads work in progress and warns you when one team's
plans will break another's.

1  Choose what to watch      [ Go to Settings ]
2  Read your current work    [ Scan now ]  (disabled until step 1)

Just trying it out?          [ Load sample data ]
```
Non-admins see: "Ask a Jira admin to set up Crosswire." and no buttons.

## 6. Radar

```
Crosswire                                                [ Scan now ]
[ Radar ]  Things  Settings

 Critical 3        Warning 5        Watch 2

 Severity [All ▾]  Team [All ▾]  Type [All ▾]  Status [Open ▾]

 Severity   Clash                                     Teams        Due
 Critical   Mobile needs v1 login endpoint on 15 Jan, PAY → MOB   9 days   [View]
            but Payments plans to remove it on 12 Jan.
 Warning    Data is changing orders table, which      DATA → CHK  16 days  [View]
            Checkout depends on.

 Showing 1–10 of 10                                      [ Previous ] [ Next ]

 Crosswire reads only watched projects and spaces.
```

### 6.1 Components
- `Heading`, `Tabs`, `Inline` for counts, four `Select` filters, `DynamicTable` for rows, `Button` for View, paging buttons.

### 6.2 Behaviour
| Action | Result |
|---|---|
| Change a filter | table reloads from page 1 |
| Press View | detail view opens, filters are remembered |
| Press Scan now | button disables; progress line appears |
| Click a count | sets the severity filter |

Sort order is fixed: severity, then nearest date, undated last. 50 rows per page.

### 6.3 Scan progress
```
Reading your work: 34 of 120.
████████░░░░░░░░░░░░░░
```
Poll `scanStatus` every 5 seconds only while `running` is true. Stop polling when it finishes, then reload the table. If some items failed: "3 items could not be read."

### 6.4 States
| State | Content |
|---|---|
| loading | `Spinner` |
| setup needed | first-run screen |
| no open clashes | "No clashes found in watched projects. This does not prove everything is safe." |
| filters hide all | "No clashes match these filters." + [Clear filters] |
| error | "Something went wrong while loading. Try again." + [Try again] |
| limit reached | warning `SectionMessage`: "Today's reading limit is reached. New changes will be read tomorrow." |

## 7. Clash detail

```
← Radar

[Critical]  Removed before needed · 9 days

v1 login endpoint

Mobile needs v1 login endpoint on 15 Jan, but Payments plans to remove
it on 12 Jan.

┌ PAYMENTS removes · 12 Jan ┐   ┌ MOBILE needs · 15 Jan ─────┐
│ “We will switch off …”    │   │ “The app calls the v1 …”   │
│ Auth platform cleanup ↗   │   │ MOB-42 Launch biometric ↗  │
│ Owner: Arun               │   │ Owner: Priya               │
└───────────────────────────┘   └────────────────────────────┘

Who to talk to
  Arun — owns the removal
  Meera — works with Arun

[ Create follow-up task ]  Acknowledge   Resolve   Not a clash
```

### 7.1 Type names shown to people

| type | label |
|---|---|
| removed_before_needed | Removed before needed |
| removed_while_in_use | Removed while still used |
| changed_under_you | Changed under you |
| delivered_too_late | Ready too late |
| two_hands | Two teams changing it |

### 7.2 Actions

| Button | Behaviour | After |
|---|---|---|
| Create follow-up task | creates task in the user's project | success message with key and link; button becomes "Open MOB-57" |
| Acknowledge | status acknowledged | lozenge "Acknowledged"; button hidden |
| Resolve | confirm modal: "Resolve this clash? It will reopen if the text still shows it." | back to radar |
| Not a clash | modal with optional reason | back to radar with "We will not raise this again." |

Project choice for the follow-up: the project of the side the user can edit; if both or neither, show a `Select` in a modal.

### 7.3 Not-a-clash modal
```
Not a clash

Crosswire will not raise this again.

Why? (optional)
[                                        ]

                       [ Cancel ]  [ Confirm ]
```

### 7.4 States
| State | Content |
|---|---|
| clash gone | "This clash no longer exists." + [Back to radar] |
| both sides hidden | "You do not have access to this clash." |
| action failed | inline error; the button stays usable |
| already resolved | grey note "Resolved by {user}" or "Resolved automatically" |

## 8. Issue panel

Narrow space, so cards stack.

```
Crosswire

[Critical] 9 days
Payments plans to remove v1 login endpoint on 12 Jan.
  Their words: “We will switch off …” — Auth platform cleanup ↗
  Your words:  “The app calls the v1 login endpoint.”

[Warning] 16 days
Data is changing orders table, which you depend on.

+1 more
[ Open radar ]
```

Rules:
- At most 3 clashes, worst first.
- The side belonging to this issue is labelled "Your words".
- No verdict buttons here; they live in the detail view.

| State | Message |
|---|---|
| never read | "Crosswire has not read this item yet." + [Read now] (admin) |
| read, none | "No clashes found. Last checked {time}." |
| unwatched project | "This project is not watched by Crosswire." |
| error | "Something went wrong while loading. Try again." |

## 9. Things

```
Things
Names teams use for shared APIs, services and data. Merge two names if
they mean the same thing.

[ ] Name                 Also called                 Kind    Teams
[x] v1 login endpoint    /v1/login                   API     2
[x] version 1 login API  —                           API     1
[ ] orders table         orders_db.orders            Table   3

[ Merge selected ]   (enabled when exactly two are ticked)
```

Merge modal:
```
Merge these things?

Keep:  (•) v1 login endpoint   ( ) version 1 login API

Clashes will be checked again. You cannot undo this.

                              [ Cancel ]  [ Merge ]
```

Because merging cannot be undone, the confirm button says **Merge**, not OK. Non-admins see the table without checkboxes.

| State | Message |
|---|---|
| empty | "No things yet. They appear as Crosswire reads your work." |

## 10. Settings

```
Settings

What to watch
  Jira projects        [ Payments × ] [ Mobile × ] [▾]
  Confluence spaces    [ Engineering × ]           [▾]

Reading
  Minimum confidence   [ 0.6 ]   Higher means fewer, surer warnings.
  Items per day        [ 500 ]   Reading uses paid AI.

[ Save ]

Try it
  [ Load sample data ]   Adds demo teams and work to this site.
```

| Event | Response |
|---|---|
| saved | success message "Saved." |
| invalid number | field error "Enter a number between 0.3 and 0.95." |
| removed a project | confirm: "Clashes from this project will be removed." |
| not admin | all fields disabled, "Only a Jira admin can change this." |

Load sample data opens a confirm modal: "This creates demo issues and pages. Do not use it on a live site." Buttons: Cancel, Load.

## 11. Rovo conversation style

**Question:** "What could break my team's work?"

> Two things could affect Mobile:
> 1. **Critical, 9 days.** Payments plans to remove the v1 login endpoint on 12 Jan. You need it on 15 Jan. ("We will switch off…", Auth platform cleanup)
> 2. **Warning.** Platform delivers the search service after you need it.
>
> Would you like a follow-up task for the first one?

**Question:** "I want to remove the orders table. Is that safe?"

> Not yet. Checkout and Reports read from it. I can only see watched projects, so check anything outside them too.

**Nothing found**

> I found nothing in watched projects that depends on it. That does not prove it is safe.

## 12. Accessibility

- Every button has a text label; no icon-only buttons.
- Links say where they go ("Open MOB-42"), not "click here".
- Tables have column headings.
- Forms have visible labels.
- Meaning never depends on colour.

## 13. Dark and light themes

UI Kit components follow the Jira theme. Do not set custom colours. Check both themes before recording the video.

## 14. What not to build

- Charts and graphs. They look impressive and answer nothing here.
- A network diagram of dependencies.
- Notifications inside the app.
- Custom branding beyond the app name and icon.

## 15. All messages

| Key | Text |
|---|---|
| setup | Choose what to watch, then scan. Or load sample data to try it. |
| noneRadar | No clashes found in watched projects. This does not prove everything is safe. |
| nonePanel | No clashes found. Last checked {time}. |
| notRead | Crosswire has not read this item yet. |
| scanning | Reading your work: {done} of {total}. |
| hidden | A restricted item also uses this. Ask your admin. |
| error | Something went wrong while loading. Try again. |
| limit | Today's reading limit is reached. New changes will be read tomorrow. |
| notAdmin | Only a Jira admin can change this. |
| noAccess | You do not have access to this clash. |
| gone | This clash no longer exists. |
| saved | Saved. |
| created | Created {key}. |
| exists | A task already exists: {key}. |
| dismissed | We will not raise this again. |
| merged | Merged. Clashes are being checked again. |

Keep these in `src/frontend/shared/messages.ts` so wording changes in one place.
