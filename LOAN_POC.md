# Loan module and Loan Repayment journey: PoC plan and contract additions

Goal (Dec 2026):
1. Extend the Studio from the dashboard to the **loan screens**.
2. Show an end-to-end **Loan Repayment** transaction driven by a Studio journey.

App: `D:\Development\Projects\flutter`, branch `minakshi_dxp`. Studio: this repo.

| Phase | Scope | Status |
|---|---|---|
| **1. Runtime foundations** | Screen arguments, data sources with parameters, input widgets, `setState` | **Done** (3 Dec 2026, uncommitted) |
| **2. Loan screens** | Loan data sources, Studio screens `loans`, `loan_detail`, `loan_transactions` with native fallback, loan `AppWidget`s, preview samples | **Done** (3 Dec 2026, uncommitted) |
| **3. Repayment journey** | Journey runner, `loan.repay.validate` / `loan.repay.submit` tasks (OBDX, with OTP), journey and screens in the Studio, "Repay" entry point | **Done** (3 Dec 2026, uncommitted) |
| **4. Studio side and docs** | Task catalog, journey editor (form, live validation), journey walk-through with sample state and chosen task outcomes, Flutter preview carries state, docs | **Done** (4 Dec 2026, uncommitted) |

---

## Contract additions in phase 1 (what designers can now use)

### 1. Screen arguments: open a screen *for* something
A `navigate` action may pass `args`. The opened screen reads them as `{{args.…}}` in its props, its **title** and its **data source params**:
```json
{ "type": "navigate", "screen": "loan_detail", "args": { "id": "{{item.id}}" } }
```
```json
{ "id": "loan_detail", "title": "Loan {{args.id}}", "root": { "type": "Text", "props": { "text": "Loan {{args.id}}" } } }
```
Ids are the app's **opaque positional ids** (`a1`, `l1` …), never real OBDX numbers. The host maps them back.

### 2. Data sources with parameters
A data alias may carry `params`, interpolated before the call (so they can use `{{args.…}}`):
```json
"data": { "loan": { "source": "loan.detail", "params": { "id": "{{args.id}}" } } }
```
The app's host receives `resolveData(source, params)`. The loan sources (`loans.list`, `loans.summary`, `loan.detail`) arrived in **phase 2**, see below. An unknown source renders empty.

### 3. Input widgets (now drawn by the app; previously "Unsupported")
| Widget | Props | Writes |
|---|---|---|
| `TextField` | `label`, `field`, `placeholder`, `keyboard` (`text`/`number`) | `state[field]` (a number for `keyboard: number`) |
| `AmountField` | `label`, `field` (default `amount`), `currency`, `placeholder` | `state[field]` as a number |
| `SelectList` | `label`, `field`, `items` (bind a list), `labelKey`, `subtitleKey`, `valueKey` | `state[field]` = the item's `valueKey`, `state['<field>Label']` = its `labelKey`; then runs its `tap` action with `{{item.…}}` |
| `OtpInput` | `field` (default `otp`), `length` (default 6) | `state[field]` (digits) |

Show what was entered with `{{state.<field>}}`, e.g. `Paying {{state.amount}} from {{state.fromLabel}}`.

### 4. `setState` action
```json
{ "type": "setState", "key": "amount", "value": 5000 }
```
This writes into the screen's state, and input widgets showing that field update (for example quick-amount chips). `value` may use placeholders: `"{{item.amount}}"`.

### Journeys
`startJourney`, `next`, `finish`, `cancelJourney` and the journey runner arrived in **phase 3**, see below.

---

## Where it is in the app (phase 1)

| File | Change |
|---|---|
| `lib/src/sdui/render/render_context.dart` | `args` in the render context (`RenderContext.build(args:)`) |
| `lib/src/sdui/view/dxp_screen_page.dart` | `DxpScreenPage(screenId, args)`, `route/open(…, args:)`; title interpolated with `args` |
| `lib/src/sdui/view/dxp_screen_view.dart` | `args`; reloads when they change; data `params` interpolated and passed to the host; `setState` redraws |
| `lib/src/sdui/dxp_actions.dart` | `navigate` passes interpolated `args`; new `setState` |
| `lib/src/sdui/dxp_runtime.dart` | `DxpHost.resolveData(source, [params])` |
| `lib/src/view/screens/retail/dxp/retail_dxp_host.dart` | Signature updated (loan sources come in phase 2) |
| `lib/src/sdui/render/widgets/input_widgets.dart` (new) | TextField, AmountField, SelectList, OtpInput (ported from the reference runtime; fields follow outside `setState` changes) |
| `lib/src/sdui/render/widgets/widget_registry.dart` | Registers the four input widgets (also sent as `supportedWidgets` at session start) |
| `test/dxp_test.dart` | 4 new tests: args in context, navigate args + data params, setState + SelectList + typing, input widgets in the pack. **44/44 pass** |

**Studio side:** nothing needed for phase 1. The registry already lists the input widgets, `navigate` may carry `args`, `setState` is an allowed action, and `params` are stored as part of the screen. The **builder preview** draws the input widgets only after the preview is rebuilt from this app version (`scripts/build_dxp_preview.sh <path to dxp-platform>`).

---

## Phase 2: the loan screens in the Studio (same way as Home)

Each loan screen works like Home does today:

- The app keeps its **own header** (title, back, filter, download).
- When the Studio has published a screen with that id and `"layout": "full"`, the **body** is the Studio's layout. Otherwise (DXP off, platform down, screen not published) the screen is exactly today's native one.
- The existing screen content is split into **blocks** (`AppWidget` names). A design places them, in any order, between its own Banners, Texts, Buttons …
- Layout screens are fetched together with the manifest, so the native body does not flash first.

| App screen | Studio screen id | Its blocks (`AppWidget` → what it is) |
|---|---|---|
| Loans list | `loans` | `loan-list-summary` → currency tabs + totals; `loan-list-accounts` → search, status filter, loan cards / table |
| Loan details | `loan_detail` (opened with `{{args.id}}` = `l1` …) | `loan-detail-banner` → outstanding (maskable) + Repay Now; `loan-detail-info` → identity and EMI grids; `loan-detail-schedule` → Schedule / Disbursements tabs |
| Loan transactions | `loan_transactions` | `loan-transactions` → account picker + transactions list with paging |

The blocks belong to their own screen: they are bound to what that screen shows (the loan being viewed, its tabs and pager). They are **not** on Home's palette.

The seed starts each screen **as today's layout**, for example:
```json
{ "id": "loan_detail", "title": "Loan details", "layout": "full", "data": {},
  "root": { "type": "Column", "props": { "padding": 0, "gap": 16 }, "children": [
    { "type": "AppWidget", "props": { "name": "loan-detail-banner" } },
    { "type": "AppWidget", "props": { "name": "loan-detail-info" } },
    { "type": "AppWidget", "props": { "name": "loan-detail-schedule" } } ] } }
```
One difference on wide screens: the native details page wraps the three parts in one outer card. The Studio layout shows them as separate cards.

### Loan data sources (CONTRACT-OBDX §6)
| Source | Params | Gives |
|---|---|---|
| `loans.list` | none | `[{id: "l1", name, number: "•••• 9012", type, status, outstanding, sanctioned, currency}]` |
| `loans.summary` | none | `{count, outstanding, sanctioned, currency, currencies}` for the first currency (amounts are never summed across currencies) |
| `loan.detail` | `id` (`l1` …) | the list fields plus `interestRate`, `nextInstallment`, `nextDueDate`, `maturityDate`, `openingDate` (ISO dates), `installmentsPaid`, `installmentsDue`, `tenureMonths`, `repaymentMode` |

Ids are positions in the OBDX loan list. Real OBDX ids and full numbers never reach a screen.

Example: a reminder above the banner on the details screen.
```json
"data": { "loan": { "source": "loan.detail", "params": { "id": "{{args.id}}" } } },
… { "type": "Banner", "props": { "title": "Next EMI {{loan.nextInstallment}} on {{loan.nextDueDate}}", "tone": "info", "icon": "calendar" } }
```

### Loan routes (`nativeRoute`, CONTRACT-OBDX §7)
| Route | Args | Opens |
|---|---|---|
| `/accounts/loans/detail` | `{"id": "{{item.id}}"}` | the native loan details screen for that loan |
| `/accounts/loans/repay` | `{"id": "{{args.id}}"}` | the native loan repayment screen (until the phase 3 journey) |

An unknown id is refused like an unknown route ("Not available in this version" plus an `ERROR` event).

### Bringing an existing Studio up to date (no `--reset`)
A fresh seed (`npm run reset`) already has everything. For a database that already has releases (local or hosted):
```
cd backend
node scripts/add-loan-screens.js
# hosted: BASE=https://<server>:8090 ADMIN_USER=<admin> ADMIN_PASSWORD=<password> node scripts/add-loan-screens.js
# self-signed certificate on a test server: add ALLOW_SELF_SIGNED=1
```
It adds the loan block names to the `AppWidget` registry entry, and saves the three screens as **drafts** (it skips any that already exist). Then, in the console, a maker submits a release and a checker approves it. Nothing goes live from the script itself.

Then rebuild the builder preview, so it can draw the loan blocks:
```
flutter build web -t lib/dxp_preview_main.dart --base-href /app/ --no-web-resources-cdn -o build/dxp_preview
```
Then copy `build/dxp_preview/*` into `backend/public/app/`. This is what `scripts/build_dxp_preview.sh <path to dxp-platform>` does.

The console preview opens loan screens with `args = {id: "l1"}` (the sample loan) and serves sample `loans.*` / `loan.detail` data.

## Where it is (phase 2)

**App** (`D:\Development\Projects\flutter`):
| File | Change |
|---|---|
| `lib/src/sdui/dxp_runtime.dart` | `DxpHost.openNative(route, [args])`, `DxpHost.layoutScreens`; `isFullLayout(id)` for any screen; layout screens fetched with the manifest |
| `lib/src/sdui/dxp_actions.dart` | `nativeRoute` passes interpolated `args` |
| `lib/src/sdui/view/dxp_screen_slot.dart` (new) | `DxpScreenSlot`: a published screen as an existing screen's body, with that screen's blocks and args |
| `lib/src/view/screens/retail/dxp/retail_dxp_host.dart` | `loans.list` / `loans.summary` / `loan.detail`; loan routes; `loanForId` / `idForLoan`; `layoutScreens` |
| `lib/src/view/screens/retail/home_dashboard_screen.dart` | Gives the host `pushRoute` (opens loan routes in the dashboard's navigator) |
| `lib/src/view/screens/retail/accounts/loan_accounts_list_screen.dart` | Body split into `LoanListSummarySection` and `LoanListAccountsSection`; Studio layout when `loans` is published full |
| `lib/src/view/screens/retail/accounts/loan_account_details_screen.dart` | `LoanDetailBannerSection`, `LoanDetailInfoSection`, `LoanDetailScheduleSection`; Studio layout with `args.id` |
| `lib/src/view/screens/retail/accounts/loan_transactions_screen.dart` | `loan-transactions` block; Studio layout below the native header |
| `lib/src/view/screens/retail/dxp/retail_loan_blocks.dart` (new) | Block names and preview builders |
| `lib/src/view/screens/retail/dxp/retail_preview_samples.dart` | Sample loan details, schedule and disbursements |
| `lib/dxp_preview_main.dart` | Preview draws the loan blocks too |
| `test/dxp_test.dart` | Loan ids, `loans.list` masking, loan routes, every loan block on sample data, allow-lists. **54/54 pass**; loan screen tests (`loan_transactions`, `corp_loans`, `accounts_polish`) 28/28 pass |

**Studio** (this repo):
| File | Change |
|---|---|
| `backend/src/validate.js` | `NATIVE_ROUTES` += `/accounts/loans/detail`, `/accounts/loans/repay`; `DATA_SOURCES` += `loans.list`, `loans.summary`, `loan.detail` |
| `backend/src/seed.js` | `AppWidget` names += the loan blocks; screens `loans`, `loan_detail`, `loan_transactions` (`layout: full`) |
| `backend/src/server.js` | Preview: sample loan sources and `args` (`{id: "l1"}` by default, or the request's `args`) |
| `backend/scripts/add-loan-screens.js` (new) | Updates an existing database through the console API (registry + drafts) |

Checked on a copy of the current database (port 8097): the script adds the registry names and 3 drafts, and a second run skips them. Validation accepts a screen with `loan.detail` params and a `/accounts/loans/repay` button. Preview returns `args.id = l1` and the sample loan. On a fresh seed, the app manifest lists `loans`, `loan_detail` and `loan_transactions`.

Note: `backend/test/smoke.js` fails at its first step on its own. It still logs in through `/api/app/v1/auth/login`, which the OBDX contract replaced with `/api/app/v1/session`.

---

## Phase 3: the Loan Repayment journey (end to end)

### How it runs
The **journey runs in the app** (CONTRACT-OBDX §5). The Studio holds its steps and screens. Its **tasks are the app's own code**, calling OBDX with the customer's OBDX session, exactly like the native repayment screen does. The platform never sees the amount, the accounts, OBDX's answers or the OTP. It only gets step events (journey id, step name, task status).

```
Repay (loan details) ──► form ──► validate ──► review ──► submit ──► done
                          ▲         │ error                 │ OTP needed (OBDX 417 + X-CHALLENGE)
                          └─────────┘                       ▼
                                                   otp ──► verify ──► done
                                                    ▲        │ wrong OTP
                                                    └────────┘   any refusal ──► failed
```

The seeded journey `loan_repay`:
```json
{ "id": "loan_repay", "title": "Repay loan", "start": "form", "steps": {
  "form":     { "screen": "loan_repay_form", "next": "validate" },
  "validate": { "task": "loan.repay.validate", "onSuccess": "review", "onError": "form" },
  "review":   { "screen": "loan_repay_review", "next": "submit" },
  "submit":   { "task": "loan.repay.submit", "onSuccess": "done", "onChallenge": "otp", "onError": "failed" },
  "otp":      { "screen": "loan_repay_otp", "next": "verify" },
  "verify":   { "task": "loan.repay.submit", "onSuccess": "done", "onChallenge": "otp", "onError": "failed" },
  "done":     { "screen": "loan_repay_result", "terminal": true },
  "failed":   { "screen": "loan_repay_failed", "terminal": true } } }
```

### Contract additions
- **`onChallenge`** on a task step (new): where to go when OBDX asks for a step-up (an OTP). It must be a screen step, and that screen's `next` runs the task again. Without `onChallenge`, a challenge goes to `onError`.
- **Journey arguments:** `{"type": "startJourney", "journey": "loan_repay", "args": {"id": "{{args.id}}"}}`. Every step's screen reads `{{args.id}}`, in props and in data `params`.
- **`state`:** what the customer entered (`state.amount`, `state.from`, `state.otp`), plus what tasks return for display (below). On an error the runner sets `state.errorMessage` and also shows it as a snackbar on the step it goes to.
- **Back** goes to the previous screen step. On the first step it leaves the journey. Close (✕) abandons the journey. `finish` ends it on a terminal step.
- A journey's definition and screens are **pinned when it starts**: a release published mid-journey does not change it.
- The app **refuses to start** a journey that uses a task it does not run ("This service is not available in this version of the app"). The Studio also refuses to save it.

### Tasks (the app's code, against OBDX)
| Task | Reads | OBDX | Gives `state` |
|---|---|---|---|
| `loan.repay.validate` | `args.id`, `state.amount`, `state.from` | `GET …/loan/{id}/outstanding?repaymentType=P`, settlement accounts (`taskCode=LN_F_LRP`) | `fromLabel`, `loanName`, `loanNumber` (masked), `currency`, `amountDisplay` |
| `loan.repay.submit` | the **reviewed** request (kept privately by `validate`), `state.otp` when challenged | `POST …/loan/{id}/repayments` (with `challengeResponse` when an OTP was asked) | success: `reference`, `paidDisplay`; challenge: `otpHint` ("3 attempts left"), clears `otp` |

Checks, the same as the native screen:
- the amount must be more than zero and not above the outstanding balance;
- a settlement account must be chosen;
- the repayment is refused if the amount or the account **changed after review**;
- after a success, a second submit is refused.

The messages are the app's own localized strings.

### New data sources
| Source | Params | Gives |
|---|---|---|
| `loan.outstanding` | `id` | `{outstanding, principal, currency}` |
| `loan.repay.accounts` | none | `[{id: "s1", name, number: "•••• 1234", subtitle: "•••• 1234 · INR 1,25,000.00", balance, currency}]` |

### Entry point
The **Repay Now** button on the loan details screen (native, or the `loan-detail-banner` block) opens the journey for that loan when `loan_repay` is published and the platform is reachable. Otherwise it opens the native repayment screen, as before. A successful repayment refreshes the loan details. Any Studio screen can also start it with `startJourney`.

### Seeded screens (start points for designers)
`loan_repay_form` (outstanding card, amount, "pay the full outstanding" chip via `setState`, account list, Review), `loan_repay_review` (summary, Confirm & pay, Change details → back), `loan_repay_otp` (OtpInput, attempts left, Verify & pay), `loan_repay_result` (reference), `loan_repay_failed`.

To bring an existing Studio up to date: `node scripts/add-loan-screens.js` (see phase 2). It now also saves these screens and the journey as drafts. Then a maker submits a release and a checker approves it.

## Where it is (phase 3)

**App:**
| File | Change |
|---|---|
| `lib/src/sdui/dxp_journey.dart` (new) | `DxpTaskResult` (success / error / challenge), `DxpTaskContext` (state, args, private memory), `DxpJourneyHandle` |
| `lib/src/sdui/dxp_runtime.dart` | `DxpHost.tasks`, `DxpHost.runTask`; `hasJourney`, `canStartJourney`, `journey(id)` (cached by the manifest's hash) |
| `lib/src/sdui/dxp_api.dart` | `GET /journeys/{id}` |
| `lib/src/sdui/view/dxp_journey_page.dart` (new) | The runner: pinned screens, steps, tasks, `onChallenge`, back/close/finish, progress bar, busy overlay, events |
| `lib/src/sdui/view/dxp_screen_view.dart` | Journey mode: pinned `doc`, shared `state`, journey handle |
| `lib/src/sdui/dxp_actions.dart` | `startJourney` (with args), `next`, `finish`, `cancelJourney`; `back` in a journey; `nativeRoute` leaves journeys too |
| `lib/src/view/screens/retail/dxp/retail_loan_repay_tasks.dart` (new) | The two tasks and two data sources on OBDX, with OTP |
| `lib/src/view/screens/retail/dxp/retail_dxp_host.dart` | Wires the tasks to the loan and accounts repositories; `tasks`, `runTask`, new sources |
| `lib/src/view/screens/retail/accounts/loan_account_details_screen.dart` | Repay opens the journey when published |
| `test/dxp_test.dart` | Full journey (validation error, review, OTP challenge, wrong OTP, result, Done), back/close, unknown task refused, unpublished journey, and the OBDX tasks (masking, checks, reviewed-only, OTP, refusals). **61/61 pass**; loan screen tests 28/28 |

**Studio:**
| File | Change |
|---|---|
| `backend/src/validate.js` | `TASKS` allow-list; `onChallenge` checked (it must target a screen); the submit-after-review rule also counts `onChallenge` / `onError` edges; `DATA_SOURCES` += `loan.outstanding`, `loan.repay.accounts` |
| `backend/src/seed.js` | Journey `loan_repay` and its 5 screens (`LOAN_REPAY()`) |
| `backend/src/server.js` | Preview sample data for the two new sources |
| `backend/scripts/add-loan-screens.js` | Also saves the journey and its screens as drafts |

Checked:
- **Upgrade script:** on a copy of the current database it saved 9 screens and the journey as drafts.
- **Fresh seed:**
  - The app manifest lists `loan_repay`, and `GET /journeys/loan_repay` returns its steps with `onChallenge`.
  - `JOURNEY_STEP` events are accepted.
  - The form screen preview resolves `loan`, `outstanding` and `accounts`.
- **Validation:** a journey with an unknown task, or a submit not preceded by a review screen, is refused. (7 Dec 2026: the review screen is now optional; a submit must be reached through its validate task instead. See LOAN_MODULE_CHANGES.md §7.)

**Not yet verified against a live OBDX:**
- an actual repayment with OTP on;
- the APK and web builds.

Try it after the release is approved: Loans → a loan → **Repay Now**.

---
## Phase 4: the Studio side of journeys

### Task catalog
`backend/src/tasks.js` lists the tasks the app runs. For each one it gives what the task reads, what it gives the next screens, and **sample** outcomes (sample values only, never a customer's).
- It is the one place the task names live: `validate.js` checks journeys against it.
- `GET /api/console/v1/tasks` returns it to the console.
- Keep it in step with the app's host `tasks` (`RetailDxpHost`, `LoanRepayTasks.names`).

### Journey editor (Journeys page)
- **Storyboard:** steps in flow order, with every edge: next, ok, error, OTP. Click a step to edit it.
- **Step form:**
  - **Kind:** screen or task.
  - **Screen steps:** the screen (with an **Edit** link), **Next**, **Terminal**.
  - **Task steps:**
    - the task, with its description, what it reads and what it gives;
    - **On success** and **On error**;
    - **On OTP challenge**, which can only point to a screen step.
  - **Actions:**
    - **Rename** rewires every edge.
    - **Make start** and **Delete**.
    - **+ Screen step** and **+ Task step**.
- **Live validation:** the publish checks run as you edit (for example "loan.repay.submit can be reached without loan.repay.validate first").
- **Definition (JSON):** under a fold. The form and the JSON stay in step both ways.

### Walk-through
It plays the **draft** journey on the **draft** screens with sample data, without publishing.
- **Start:** set `args` (default `{"id":"l1"}`) and pick a sample customer.
- **Screen steps:**
  - They are drawn by the real Flutter renderer, or by the simulator when there is no Flutter build.
  - The screen's buttons work: next, back, finish, cancel.
  - What the designer types is carried to the next step, as in the app.
- **Task steps:** the walk stops, and the designer picks what OBDX answers.
  - The choices are success, error and OTP challenge. Each is prefilled from the catalog's samples and can be edited.
  - The walk then follows `onSuccess`, `onError` (with `state.errorMessage`) or `onChallenge`.
- **State box:** shows what was typed plus what the tasks gave. Edit it to try other values.
- **Trail:** lists the steps taken. The current step is highlighted in the storyboard.

### Preview app change (Flutter)
`lib/src/sdui/preview/dxp_preview_app.dart`:
- It takes a `state` in the Studio's message.
- It sends its state with every action.
- It runs `setState` itself, as the app does.
- It interpolates the screen title.

To rebuild, run `flutter build web -t lib/dxp_preview_main.dart --base-href /app/ --no-web-resources-cdn -o build/dxp_preview` and copy the output to `backend/public/app`. Run the build from PowerShell: Git Bash rewrites `/app/` into a Windows path.

## Where it is (phase 4)
| File | Change |
|---|---|
| `backend/src/tasks.js` (new) | Task catalog |
| `backend/src/validate.js` | `TASKS` from the catalog |
| `backend/src/server.js` | `GET /tasks` |
| `backend/public/console/app.js` | Journeys page: storyboard, step form, live validation, JSON fold, walk-through |
| `backend/public/console/console.css` | Styles for the above |
| `backend/public/app/` | Rebuilt Flutter preview |
| `lib/src/sdui/preview/dxp_preview_app.dart` (app) | `state` in and out, `setState` in the preview, title interpolation |

Checked on a test Studio (fresh seed, port 8097):
- **Walk-through:**
  - `loan_repay` was walked from start to end: form → validate → review → submit → OTP challenge → otp → verify → error → failed, then back.
  - The amount, account and OTP typed in the Flutter preview reached the tasks' state.
- **Editor:**
  - Renaming a step rewired its edges.
  - Live validation flagged a submit placed straight after a task.
  - Saving the draft returned no warnings.
- **App tests:** **61/61 pass**.

Not covered:
- The walk-through does not call OBDX: the designer chooses the task answers.
- The toolbar **Next ›** does not collect text still being typed in the Flutter preview. Use the screen's own button.
