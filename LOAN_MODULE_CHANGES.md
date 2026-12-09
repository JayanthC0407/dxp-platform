# Loan module in the DXP Studio: change document

**What this is:** every change made to bring the **loan module** (loan list, loan details, loan transactions and the **Loan Repayment** transaction) under the DXP Design Studio. For each file it gives what changed and why, then how to test it.

**Repos and branches**

| Part | Folder | Branch |
|---|---|---|
| Studio (backend, console, seed) | `D:\New Application\Digital_in_use\dxp-platform` | current branch |
| Demo Bank app (Flutter) | `D:\Development\Projects\flutter` | `minakshi_dxp` |

**Status (4 Dec 2026):**
- Nothing is committed in either repo.
- App tests: 61/61 pass in `test/dxp_test.dart`; the loan screen tests pass too.
- **Not yet tested against a live OBDX:** a real repayment with OTP, and the APK and web app builds.

For the contract details, see [LOAN_POC.md](LOAN_POC.md): the phase plan, JSON examples and the data source shapes.

---

## 1. Summary

**Before:** the Studio could design the **Home dashboard** and inquiry screens only. Screens could not be opened "for" a record. They could not take input. There was no way to run a money-movement transaction.

**After:**
1. **Loan screens are designable.**
   - `loans`, `loan_detail` and `loan_transactions` are Studio screens, built the same way as Home.
   - The app keeps its own header.
   - The Studio layout replaces the body when it is published.
   - When it is not published, or the platform is down, the native screen is shown.
2. **Loan Repayment is a Studio journey.**
   - The journey `loan_repay` runs in the app: form → validate → review → submit → (OTP) → result.
   - The screens come from the Studio.
   - The two **tasks** are the app's own code against OBDX. The platform never sees the amount, the accounts or the OTP.
3. **Designers can build and test journeys in the console.**
   - A step editor with live validation.
   - A **walk-through** that plays the draft journey on the real Flutter renderer with sample data. At each task step, the designer picks what OBDX answers.

The work was done in four phases:

| Phase | What | Main purpose |
|---|---|---|
| 1. Runtime foundations | Screen arguments, data source parameters, input widgets, `setState` | Let a screen be opened *for* one record and take input: needed by everything below |
| 2. Loan screens | Loan data sources, block split of the native screens, Studio screens, preview samples | Design the loan screens the same way as Home |
| 3. Repayment journey | Journey runner, the two OBDX tasks with OTP, the journey and its screens, Repay entry point | An end-to-end transaction driven by the Studio |
| 4. Studio tooling | Task catalog, journey editor, walk-through, preview carries state | Make journeys designable and testable without publishing |

---

## 2. Flutter app changes (`D:\Development\Projects\flutter`)

### 2.1 SDUI runtime: `lib/src/sdui/`

| File | Status | What changed | Why |
|---|---|---|---|
| `render/render_context.dart` | Modified | `RenderContext.build(args:)`: `args` is part of the render context | Screens read `{{args.id}}` in props, title and data params |
| `render/widgets/input_widgets.dart` | **New** | `TextField`, `AmountField`, `SelectList`, `OtpInput`. Each writes `state[field]`. Fields follow outside `setState` changes | A journey needs input. Before this, these widgets showed "Unsupported" |
| `render/widgets/widget_registry.dart` | Modified | Registers the four input widgets. They are also sent as `supportedWidgets` at session start | The platform knows this app version can draw them |
| `view/dxp_screen_page.dart` | Modified | `DxpScreenPage(screenId, args)`, `route/open(…, args:)`. The title is interpolated with `args` | Open a screen for a given record, e.g. "Loan l1" |
| `view/dxp_screen_view.dart` | Modified | Takes `args` and reloads when they change. Data `params` are interpolated and passed to the host. `setState` redraws. In **journey mode** it takes a pinned `doc`, a shared `state` and a journey handle | Screens with parameters, and screens as steps of a journey |
| `view/dxp_screen_slot.dart` | **New** | `DxpScreenSlot`: a published screen drawn as an existing native screen's body, with that screen's blocks and args | The loan screens keep their native header and use the Studio layout for the body |
| `dxp_actions.dart` | Modified | `navigate` passes `args`. New `setState`. `nativeRoute` passes `args` and also leaves journeys. New `startJourney` (with args), `next`, `finish`, `cancelJourney`. Inside a journey, `back` goes to the previous step | Actions that designers can put on buttons |
| `dxp_runtime.dart` | Modified | `DxpHost.resolveData(source, [params])`, `openNative(route, [args])`, `layoutScreens`, `tasks`, `runTask(task, ctx)`. Runtime: `isFullLayout(id)`, layout screens fetched with the manifest, `hasJourney`, `canStartJourney(id)`, `journey(id)` (cached until the manifest hash changes) | The host contract the app implements, and journey lookups |
| `dxp_api.dart` | Modified | `GET /journeys/{id}` | Fetch a journey definition |
| `dxp_journey.dart` | **New** | `DxpTaskStatus` (success, error, challenge), `DxpTaskResult`, `DxpTaskContext` (journey, step, state, args, **private** memory), `DxpJourneyHandle` | Types shared by the runner and the tasks. Private memory holds what must never reach a screen (the reviewed request) |
| `view/dxp_journey_page.dart` | **New** | The **journey runner**: | Runs Studio journeys safely in the app |
| | | • pins the journey and its screens at start, so a mid-journey release does not change them | |
| | | • refuses to start if a task is not in `host.tasks` | |
| | | • runs task steps and follows `onSuccess` / `onError` / `onChallenge`; an error sets `state.errorMessage` | |
| | | • back, close, finish; progress bar; busy overlay | |
| | | • sends `JOURNEY_*` events only (step names and task status, no customer data) | |
| `preview/dxp_preview_app.dart` | Modified (phase 4) | Accepts `state` in the Studio's message. Sends its `state` with every action. Runs `setState` itself. Interpolates the title | The console walk-through can carry typed values from step to step. It also fixes a race where "Pay the full outstanding" erased the chosen account |

### 2.2 Retail host and loan screens: `lib/src/view/screens/retail/`

| File | Status | What changed | Why |
|---|---|---|---|
| `dxp/retail_dxp_host.dart` | Modified | **Data sources:** `loans.list`, `loans.summary`, `loan.detail`, `loan.outstanding`, `loan.repay.accounts`. **Routes:** `/accounts/loans/detail`, `/accounts/loans/repay`. **Ids:** `loanForId` / `idForLoan` (positional ids `l1`, `s1`). Also `layoutScreens`, `tasks` and `runTask` wired to the loan and account repositories; `loanRepayJourney = 'loan_repay'` | The app gives Studio screens loan data from OBDX. Real OBDX ids and full account numbers never reach a screen or the platform |
| `dxp/retail_loan_repay_tasks.dart` | **New** | `LoanRepayTasks`: | The transaction logic, kept in the app |
| | | • `loan.repay.validate`: checks the amount (> 0, ≤ outstanding) and the account, then keeps the reviewed request privately | |
| | | • `loan.repay.submit`: pays **only what was reviewed** (`POST …/loan/{id}/repayments`). OBDX `417 + X-CHALLENGE` becomes a *challenge* (OTP) and is retried with `challengeResponse`. Refused after a success | |
| | | • the two data sources; masked numbers only | |
| `dxp/retail_loan_blocks.dart` | **New** | Loan block names (`loan-list-summary`, `loan-list-accounts`, `loan-detail-banner`, `loan-detail-info`, `loan-detail-schedule`, `loan-transactions`) and their preview builders | Parts of the native screens that a Studio layout can place |
| `dxp/retail_preview_samples.dart` | Modified | Sample loan details, schedule and disbursements | The Studio preview draws loan blocks with sample data, never OBDX data |
| `accounts/loan_accounts_list_screen.dart` | Modified | Body split into `LoanListSummarySection` and `LoanListAccountsSection`. Uses the Studio layout when `loans` is published with `"layout": "full"` | The loan list is designable, with the native screen as fallback |
| `accounts/loan_account_details_screen.dart` | Modified | Split into `LoanDetailBannerSection`, `LoanDetailInfoSection` and `LoanDetailScheduleSection`. Uses the Studio layout with `args.id`. **Repay Now** opens the `loan_repay` journey when `canStartJourney`, otherwise the native repayment screen. A successful repayment refreshes the details | Designable details screen; the entry point to the journey |
| `accounts/loan_transactions_screen.dart` | Modified | `loan-transactions` block; Studio layout below the native header | Designable transactions screen |
| `home_dashboard_screen.dart` | Modified | Gives the host `pushRoute` | Loan routes opened from a Studio screen appear beside the sidebar on web, like other menu screens |

### 2.3 Preview entry point and tests

| File | Status | What changed | Why |
|---|---|---|---|
| `lib/dxp_preview_main.dart` | Modified | The preview draws Home's blocks **and** the loan blocks | The Studio builder can preview loan screens |
| `test/dxp_test.dart` | Modified | New groups and tests: | Regression cover. **61/61 pass** |
| | | • "Arguments, parameters and inputs" | |
| | | • loan block names and preview builders | |
| | | • "Journeys (CONTRACT-OBDX §5)": the full repayment, back/close, unknown task refused | |
| | | • "Loan repayment tasks (OBDX)": masking, checks, reviewed-only, OTP, refusals | |


---

## 3. Studio changes (`dxp-platform`)

| File | Status | What changed | Why |
|---|---|---|---|
| `backend/src/tasks.js` | **New** (phase 4) | **Task catalog**: `loan.repay.validate` and `loan.repay.submit`, each with a title, description, what it reads, what it gives, and **sample** outcomes (success, error, challenge) | One place for task names: publish checks and the console walk-through both use it. Sample values only |
| `backend/src/validate.js` | Modified | **Allow-lists:** `NATIVE_ROUTES` += `/accounts/loans/detail`, `/accounts/loans/repay`; `DATA_SOURCES` += `loans.list`, `loans.summary`, `loan.detail`, `loan.outstanding`, `loan.repay.accounts`; `TASKS` comes from the catalog. **Journey checks:** an unknown task is refused; `onChallenge` must target a screen step; every path from the start to a `<x>.submit` task must pass the success edge of its `<x>.validate` task (the app pays only what validate checked). A review screen is optional: the bank decides (changed 7 Dec 2026; it used to be mandatory) | A journey or screen the app cannot run cannot be saved or published. A payment step must always follow a review screen |
| `backend/src/server.js` | Modified | Sample data for the loan sources in the preview. `/preview` accepts `args` (default `{id: "l1"}`). New `GET /api/console/v1/tasks`. New `POST /api/console/v1/{screens|journeys|themes|assignments}/{id}/discard` (designer/admin): the draft goes back to the last released version, audited as `DRAFT_DISCARDED`; refused (409) for something never released | Console previews of loan screens and journeys with sample data |
| `backend/src/seed.js` | Modified | `AppWidget` registry names += the loan blocks. Screens `loans`, `loan_detail`, `loan_transactions` (`layout: full`, starting as today's layout). Journey `loan_repay` and its 5 screens: `loan_repay_form`, `loan_repay_review`, `loan_repay_otp`, `loan_repay_result`, `loan_repay_failed` | A fresh Studio starts with the whole loan module ready to edit |
| `backend/scripts/add-loan-screens.js` | **New** | Brings an **existing** database up to date through the console API: registry names, then the 8 screens and the journey as **drafts**. Skips any that exist. Settings: `BASE`, `ADMIN_USER`, `ADMIN_PASSWORD`, `ALLOW_SELF_SIGNED` | The seed only fills a new database. This adds the loan module without `--reset`, which would wipe releases and audit. Nothing goes live from it |
| `backend/public/console/app.js` | Modified (phase 4) | **Journeys page rewritten:** | Designers can build a journey without editing JSON, and test it end to end before publishing |
| | | • storyboard with all edges (next / ok / error / OTP) | |
| | | • step form (screen or task, targets, start, terminal, rename that rewires edges, add, delete) | |
| | | • live validation using the publish checks | |
| | | • JSON under a fold | |
| | | • **walk-through**: draft screens via `/preview`, with task outcomes chosen from the catalog, a state box and a trail | |
| | | The preview listener now also passes the preview's `state` | |
| `backend/public/console/console.css` | Modified | Styles for the editor and the walk-through | |
| `backend/public/app/` | Rebuilt | Flutter preview web build from the app branch | Draws input widgets and loan blocks, and carries state |
| `LOAN_POC.md` | **New** | Phase plan, contract additions and per-phase notes | Reference for designers and developers |

Not part of this change: `backend/data/db.json`. It is the running Studio's database, changed by using the Studio (drafts, releases, audit). Do not commit it, and do not revert it (that would remove the loan screens, journey versions and releases from your Studio).

---

## 4. How it works at runtime

```
Studio (maker → checker release) ──manifest──► App
                                                 │
 Loans / Loan details / Transactions:            │ published with layout "full"?  yes → Studio body (blocks + Studio widgets)
                                                 │                                no  → native screen (unchanged)
 Repay Now ─► canStartJourney('loan_repay')? ──yes──► DxpJourneyPage
                                                 └─no──► native repayment screen

 DxpJourneyPage:  form ─► [validate] ─► review ─► [submit] ─► done
                    ▲ error ┘                      │ OTP (OBDX 417)   └ error ─► failed
                                                   ▼
                                                  otp ─► [verify = submit again]
 [task] = app code → OBDX with the customer's session; the platform only gets JOURNEY_* events.
```

---

## 5. How to test

### 5.1 Automated tests (app)
```powershell
cd D:\Development\Projects\flutter
flutter test test/dxp_test.dart
flutter test test/loan_account_test.dart test/loan_transactions_test.dart test/corp_loans_test.dart test/accounts_polish_test.dart
```
Expected: `All tests passed!`. `dxp_test.dart` has 61 tests.

`backend/test/smoke.js` in the Studio already failed before this change: it uses the removed `/api/app/v1/auth/login`. Do not use it.

### 5.2 Get the loan module into a Studio
**Fresh Studio:** a new or reset database already contains everything (`npm run reset` in `backend` wipes releases and audit, so use it on test data only).

**Existing Studio** (your local one, or a hosted one). Start the Studio on the new code first, then run:
```powershell
cd "D:\New Application\Digital_in_use\dxp-platform\backend"
node scripts/add-loan-screens.js
```
For a hosted Studio, set `BASE=https://<server>:8090`, `ADMIN_USER` and `ADMIN_PASSWORD`, plus `ALLOW_SELF_SIGNED=1` for a self-signed certificate.

Expected:
- `ok - draft screen "…" saved` for the 8 screens;
- `ok - draft journey "loan_repay" saved`.

A second run skips everything.

**Check:** in the console, **Screens** lists `loans`, `loan_detail`, `loan_transactions` and the `loan_repay_*` screens as drafts. **Journeys** lists `loan_repay`.

### 5.3 Rebuild the builder preview (after any app change to the preview)
Run from **PowerShell**. Git Bash rewrites `/app/` into a Windows path.
```powershell
cd D:\Development\Projects\flutter
flutter build web -t lib/dxp_preview_main.dart --base-href /app/ --no-web-resources-cdn -o build/dxp_preview
robocopy build\dxp_preview "D:\New Application\Digital_in_use\dxp-platform\backend\public\app" /E
```
Then hard-refresh the console (Ctrl+F5).

### 5.4 Console tests (no app or OBDX needed)

**Screens builder**

| # | Steps | Expected |
|---|---|---|
| S1 | Screens → `loan_detail` → Open builder | Preview shows the banner, info and schedule blocks for "Sample Home Loan" |
| S2 | Add a Banner with title `Next EMI {{loan.nextInstallment}}` and data `loan` = `loan.detail`, params `{"id":"{{args.id}}"}` | Banner shows the sample EMI. Save gives no warnings |
| S3 | Add a Button with `nativeRoute` `/accounts/loans/unknown` | Validation error: route not in the app's route table |

**Journey editor**

| # | Steps | Expected |
|---|---|---|
| J1 | Journeys → `loan_repay` | Storyboard shows 8 steps with ok / error / OTP edges and "✓ Passes the publish checks" |
| J2 | Click `review` → rename it to `check` | Every edge that pointed to `review` now points to `check` |
| J3 | Click `form` → set **Next** to `submit` (skipping validate) | Red validation: "loan.repay.submit" can be reached without "loan.repay.validate" first |
| J3b | Set `form` back to `validate`, then delete `review` and set `validate` → **On success** to `submit` | ✓ Passes: a review screen is optional |
| J4 | Click `submit` → **On OTP challenge** list | Only screen steps are offered |
| J5 | Change the task of a step in the JSON fold to `foo.bar` | Validation: task is not one the app runs |
| J6 | Undo J2 to J5, then **Save draft** | "Journey draft saved", with no warnings |
| J7 | Make any change and save, then press **Discard changes** (journey page) or **Discard** (Releases → Unreleased draft changes) | Confirm dialog; the draft goes back to the last released version and leaves the unreleased list. Nothing live changes |

**Walk-through**

| # | Steps | Expected |
|---|---|---|
| W1 | **Start** | The form screen is drawn by the Flutter preview: outstanding 1,640,000 INR, amount field, account list |
| W2 | Tap "Pay the full outstanding", pick Sample Savings, tap **Review repayment** | The state box shows `amount`, `from: s1` and `fromLabel`. The walk stops at task `loan.repay.validate` |
| W3 | **Answer** the Error outcome | Back on the form, with the error message in `state.errorMessage` |
| W4 | Review again, then **Answer** Success | Review screen shows ₹2,000.00, Sample Savings, Sample Home Loan |
| W5 | **Confirm & pay**, then **Answer** OTP challenge | OTP screen. Enter `123456` and tap **Verify & pay** → task `verify` |
| W6 | **Answer** Success | Result screen with reference `SAMPLE-REF-0001`. Tap **Done**: the panel shows "Journey ended: finished on "done"" |
| W7 | Restart, reach the review screen, tap **Change details** | Back on the form, values kept |

The walk-through never calls OBDX: the designer chooses the task answers.

### 5.5 End-to-end in the app (needs OBDX)
1. **Release:** in the console, a maker submits a release with the loan drafts, and a checker approves it.
2. **Start the app** with DXP on, pointed at this Studio, and sign in as a retail user with a loan.

| # | Steps | Expected |
|---|---|---|
| E1 | Open **Loans** | The native header; the body is the Studio layout. Changing the layout and releasing again updates it |
| E2 | Open a loan | Details for that loan (`args.id`); the title and data use it |
| E3 | Stop the Studio and reopen Loans / details | Native screens, unchanged (fallback) |
| E4 | Studio up: **Repay Now** | The journey opens: form with the real outstanding and settlement accounts (masked) |
| E5 | Enter more than the outstanding → Review | Error message, stays on the form |
| E6 | Valid amount and account → Review → Confirm & pay | With OTP off: result with the OBDX reference. With OTP on: OTP screen, then the result |
| E7 | Enter a wrong OTP | Stays on the OTP screen with OBDX's message and attempts left |
| E8 | Back from the review; ✕ on any step | Back goes to the form; ✕ leaves (`JOURNEY_ABANDONED`) |
| E9 | After success | Loan details refresh with the new outstanding |
| E10 | Unpublish `loan_repay` (or DXP off) → Repay Now | The native repayment screen opens |
| E11 | Console → Dashboard / audit | `JOURNEY_STARTED`, `JOURNEY_STEP`, `JOURNEY_COMPLETED` or `JOURNEY_ABANDONED` events, with no amounts, account numbers or OTP |

---

## 6. Known limits and follow-ups
- **Not yet tested against a live OBDX:** the repayment and OTP flow (E4 to E9), and the APK and web app builds.
- **Walk-through:** the toolbar **Next ›** does not pick up text still being typed in the Flutter preview. Use the screen's own button.
- **Task catalog:** `backend/src/tasks.js` must stay in step with the app's `RetailDxpHost.tasks` / `LoanRepayTasks.names`. A task added in only one place is refused, by the Studio at save or by the app at start.
- **Fallback:** an app version without these changes ignores the loan screens and the journey, and keeps its native screens.

---

## 7. Changing a journey from the Studio (added 7 Dec 2026)

### Where things live
- **The journey is defined in the Studio, not in OBDX.** OBDX has no journey: it only offers the APIs (outstanding, settlement accounts, repayment). The journey's steps are stored in the Studio's database (`backend/data/db.json` → `items.journey.loan_repay`) and edited on the **Journeys** page. A new database gets its first version from `backend/src/seed.js` (`LOAN_REPAY()`).
- **The rules a journey must pass** are in `backend/src/validate.js` (`checkJourney`). The same checks run while editing (live validation), on save (as warnings) and on **Submit for approval** (blocking).
- **The tasks** (the steps that call OBDX) are app code: `retail_loan_repay_tasks.dart`, listed for the Studio in `backend/src/tasks.js`.

### Journey rules (`checkJourney`)
1. `start` and every step target (`next`, `onSuccess`, `onError`, `onChallenge`) must exist.
2. Each step is a screen (which must exist) or a task (which must be in the task catalog).
3. A screen step that is not terminal needs `next`.
4. A task step needs `onSuccess` and `onError`.
5. `onChallenge` must point to a screen step (the OTP screen).
6. **Payment safety:** every path to a `*.submit` task must go through the success edge of its `*.validate` task. A review screen is optional.

### What you can change without an app release
- Add, remove or reorder **screen** steps (for example remove `review`, or add a terms screen before `submit`).
- Change any screen's layout and text, and where each task outcome goes.
- **Not possible from the Studio:** a new kind of task (a new API call). That needs app code and an entry in `tasks.js`.

Example: the flow without a review page (form → validate → submit → OTP → verify → done):
```json
"form":     { "screen": "loan_repay_form", "next": "validate" },
"validate": { "task": "loan.repay.validate", "onSuccess": "submit", "onError": "form" },
"submit":   { "task": "loan.repay.submit", "onSuccess": "done", "onChallenge": "otp", "onError": "failed" },
"otp":      { "screen": "loan_repay_otp", "next": "verify" },
"verify":   { "task": "loan.repay.submit", "onSuccess": "done", "onChallenge": "otp", "onError": "failed" }
```
`submit` → **On success** must be `done`: when OBDX does not ask for an OTP, the payment is complete at that point.

### Mapping to the OBDX calls
| Step | OBDX calls |
|---|---|
| `form` screen (data sources) | outstanding, settlement accounts (demand deposits) |
| `validate` task | outstanding and settlement accounts again, to check; nothing changes in OBDX |
| `submit` task | POST repayment → 417 + X-CHALLENGE when an OTP is needed |
| `verify` task (OTP entered) | POST repayment with the OTP → success |

### Undoing unreleased changes
- **Discard changes** (journey page) or **Discard** (Releases → Unreleased draft changes): the draft goes back to the version that is **live**. Nothing live changes. Something never released cannot be discarded.
- **"Unreleased changes" means the draft differs from the live version** (changed 7 Dec 2026). Before, it was compared with the newest version, which broke after a rollback: the Discard button disappeared, or discarding went to the wrong version.

### Deleting a journey (or screen, theme) created by mistake
- **Delete journey** on the journey page, or **Delete** next to it under Releases → Unreleased draft changes. Only for items that have **never been released**.
- Refused while another draft still uses it (a screen with `startJourney` to it, a journey step showing the screen, an assignment using the theme), or while a release awaiting approval contains it.
- A released item cannot be deleted: old releases and rollbacks refer to its versions. To stop using a released journey, remove the buttons that start it and release that.
- Endpoint: `DELETE /api/console/v1/{screens|journeys|themes|assignments}/{id}` (designer/admin), audited as `DRAFT_DELETED`.

### Going back to an earlier version of one journey
- On the journey page, open **Released versions**. Every released version is listed with its release number and note; the live one is tagged.
- **Load into draft** copies that version into the draft (this journey only; nothing live changes). Submit and approve a release: it goes live as a new version (e.g. v1's content becomes v3).
- Prefer this to **Roll back** on the Releases page: a rollback sets *everything* (all screens, journeys, themes) to an old release's state, and also resets their drafts to it.
- Endpoint: `POST /api/console/v1/{screens|journeys|themes|assignments}/{id}/restore` with `{"version": n}` (designer/admin), audited as `DRAFT_RESTORED`.

### When changes reach the app
After the release is approved, the app picks up the new journey on its next manifest refresh. A journey already in progress finishes on the version it started with. Payments are real OBDX calls, so the loan's outstanding and transaction history change in OBDX (not yet verified against a live OBDX).


---

## 8. Home on web with the Studio: two columns and the segment section (8 Dec 2026)

**Problem:** with the Studio connected, the web Home was one long column, and segment customers lost their banner and cards. Without the Studio, Home was correct.

**Causes:**
- When `home` is published with `"layout": "full"`, the app hands its whole body to the Studio's screen. The segment section was only drawn in the native layout.
- The Studio's `home` was a plain `Column`. The app already had a two-column `Grid` block, but the Studio's widget registry didn't list it.

**Changes:**

| Where | File | Change |
|---|---|---|
| App | `lib/src/view/screens/retail/home_dashboard_screen.dart` | With a Studio Home, the segment section (banner and cards) is drawn above the Studio's body on web and mobile, as in the native Home |
| Studio | `backend/src/seed.js` | `Grid` block in the registry (`gap`, `collapseBelow`). The seeded `home` is a flat `Grid` of independent cards in pairs (accounts, spendings, recent transactions, loans, quick links, offers), then the banner and quick actions full width |
| Studio | `backend/public/shared/renderer.js` | The console simulator draws a `Grid` as one column, as the app does on a phone |
| Studio | `backend/public/console/app.js` | Screen builder: the outline labels a Grid's children **(left)**, **(right)** or **(full width)** and shows each AppWidget's name; a card directly in a Grid has **Move to right column → / ← Move to left column** (swaps it with the card beside it) and a **Full width** checkbox; **Wide (web)** previews the screen at web width, scaled to fit the panel so the whole screen shows |
| Studio | `backend/public/console/console.css` | Wide preview frame; the preview panel no longer cuts off the left side |
| Studio | `backend/scripts/home-two-columns.js` (new) | For an existing Studio: registers `Grid` and saves `home` as a **draft**: a flat Grid of independent cards, ordered so they land where the native web Home has them (accounts, recent transactions, quick links left; spendings, loans, cards, offers right; anything else left), with banners and quick actions as full-width rows at the end. Works on a `Column` Home, a flat `Grid` Home, or a Grid whose cards were grouped into left/right Columns (it ungroups them). A second run skips |

**How the Grid lays out:** every card is its own child. On web they fill the screen left to right, two per row: 1st left, 2nd right, 3rd left … Each column stacks at its own height (a short card is never stretched). A full-width child takes a whole row, and the alternation starts again after it, so put full-width rows after the cards. Below 920 px wide it is one column, in the order of the children.
```
Grid
├─ AppWidget retail-accounts               (left)
├─ AppWidget spend-summary                 (right)
├─ AppWidget recent-account-transactions   (left)
├─ AppWidget loan-summary                  (right)
├─ AppWidget quick-links                   (left)
├─ Banner                                  (full width)
└─ QuickActions                            (full width)
```

**Designing it in the builder:** tick **Wide (web)** to see both columns. Select the Grid and add a widget from the palette; it goes to the end (or after the selected card). Select a card and use **Move to right column / left column** to swap it with the card beside it, or ↑ ↓ to move it through the order. Tick **Full width** for a card that should span both columns. Earlier drafts grouped the cards into a left and a right `Column`; that still renders, but the script now ungroups them so each card can be moved on its own.

**Apply to an existing Studio (local or server):**
```bash
cd backend
BASE=http://127.0.0.1:8090 ADMIN_USER=admin ADMIN_PASSWORD='<admin password>' node scripts/home-two-columns.js
```
Then, in the console: **Screens → home** (check the order; use ↑ ↓ to choose what sits left and right), **Releases → Submit** (maker), **Approve** (checker).

**Needs the new app build:** the segment section fix is app code. The Grid block was already in the app's pack (`minakshi_dxp`).

**Checked:**
- A fresh seed's `home` is a flat `Grid` and passes validation.
- On a copy of the local database (Home draft grouped into left/right Columns), the script made a flat draft: retail-accounts, spend-summary, recent-account-transactions, loan-summary, quick-links, Banner (full), QuickActions (full). A second run skipped it.
- In the builder at 1600 px: the Wide (web) preview showed the whole screen inside the panel (scale 0.6); at narrow widths it scales down instead of being cut off. Selecting spend-summary (right) and pressing ← Move to left column swapped it with retail-accounts.
- App tests (`dxp_test`, `customer_segment_test`, Home tests): 87/87 pass.

**Not yet checked:** the deployed web app with a segment user, after the release.
