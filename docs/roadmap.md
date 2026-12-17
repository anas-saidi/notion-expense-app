# App roadmap

Updated 2026-11-04. Single source of pending product work. Read with `AGENTS.md` and `design.md`; historical reviews describe evidence, not a second backlog.

## Agent protocol

- Start with `git status` and latest `origin/main`. Preserve others' changes. Pick one bounded item; honor an explicit user priority over this ordering.
- States: `todo` = unstarted/full scope still pending; `doing` = claimed; `verify` = candidate implementation exists, acceptance/release pending; `blocked` = name the dependency; `parked` = deferred; `done` = acceptance met with evidence. `verify` is not an invitation to reimplement.
- When claiming, set `doing` and add owner/branch/date to the row. When handing off, record the next concrete step or blocker. Do not leave an abandoned claim without context.
- Mark `done` only after its acceptance checks pass. Record commit, verification and deployment reference, or explicit user acceptance of local-only scope. A build, local screenshot or “implemented” message alone does not establish a shipped fix. Reopen the same ID for a regression; do not create duplicates.
- Keep completed IDs in **Done** with one-line evidence; do not delete history or renumber. Merge duplicate feedback into existing rows. Update this file in the same change as the work; update `design.md` only for durable conventions.
- For UI, inspect actual narrow/wide renders and light/dark themes affected. Check keyboard/accessibility and real iPhone behavior where relevant; state unverified conditions. Financial writes need meaningful regression tests and preservation of existing coordination/idempotency. Never save real money records merely to test visuals.
- Priorities: P1 = correctness or core access; P2 = functional/interaction improvement; P3 = polish. Dependencies appear in the row; start with P1 unless directed otherwise.

## Intake and existing work

`C1`–`C22` refer to the 2026-11-04 feedback on the production app. `I1` = contributions unavailable on iPhone; `I2` = remaining strokes through glass; `I3` = quick notes for later processing. Earlier seven localhost annotations are **previous local feedback**, not these C numbers.

Baseline inspected: `origin/main` at `3d1d5b8`. Production annotations and local candidates are different evidence: do not assume an old production screenshot disproves an unpublished local fix, or that a local fix is shipped.

Uncommitted candidates exist in the `notion-expense-glass-calibration` checkout: gentler shared picker panels; stroke-free dense controls; account artwork in composer/options; unframed scope mascots; glass dismiss controls; simplified balance-check disclosure. Local browser checks and 640 tests/build passed; no commit/deployment acceptance. Local notes live in `docs/glass-calibration/` in that checkout and may be absent from a fresh clone. Inspect/reuse these changes before R03–R07, R15 or R20. They do not establish a full-app audit or real-iPhone acceptance.

## Couple contribution hero (verify)

- Local candidate replaces the Couple Home amount with the two light mascots, the joint category plan, and named partner contribution controls. Confirmed targets drive progress; unconfirmed estimates and repayments are labeled separately. Model tests and local sample renders cover confirmed and estimated states. Verify live household data, accessible controls, dark theme, wide layout and iPhone before acceptance. Local finance records remain unavailable in this session.

- Dec 13 Joined follow-up: keep the two mascots, agreed contributions and account context. Open the saved receipt from the central plan to see existing scoped Assigned and Spent totals. The Joined hero uses one delayed cached-refresh or failed-read status; estimates and repayments remain distinct. Production and physical iPhone acceptance tracked separately.

## Reduced mascot direction (verify)

- Main Home, Budget and Reflect overviews put financial information first and omit the large mascot. Partner scope artwork remains in the header. Home exposes partner contribution controls as named buttons and reports unavailable contributions explicitly. Reflect keeps its view switch and activity chart. Verify loaded contribution states, narrow/wide layouts, dark theme and real iPhone behavior before acceptance; shared database access is unavailable in this local session. The Couple total combines both contributions due; named controls show each partner. Verify after deployment before marking accepted.

## January planner capacity (verify)

- Keep the signed capacity amount and currency readable above the fade on short phones. Local branch `fix/plan-capacity-legibility` based on `3532eee`; preserve the mascots, approved spacing on taller screens, and all funding logic. Chrome fixture: 390×672 baseline clipped the amount; candidate showed the complete `−881 MAD`; 320×620 dark and 430×860 light passed without sideways overflow. Real iPhone and production release remain unverified.

## Joint shortfall workflow (verify)

- Dec 16 two-tap candidate: tapping a Joined funding warning opens the prefilled contribution confirmation directly when the current-month ledger projects exactly zero remaining shortfall. When no agreement exists it can propose a first agreement using the verified account split, provided the same projection passes. Show the specific refresh action if inputs are unsettled, and never promise resolution from a jar review or a transfer that hasn't occurred. No live budget changes or production release. Revalidate the owner's 89 MAD case on a phone.


- Dec 10 candidate, `fix/shortfall-workflow`: live joint coverage is labeled as assignments, not cash available. A dedicated month/scope sheet explains the amount and routes to the same month’s contributions, a blank-amount transfer form, or the actual category workspace. The mobile planner prioritizes capacity and the separate save prerequisite; Contributions keeps compact named partner selectors and a separate record/edit path. No funding formulas or storage changes. Keep physical iPhone and deployment verification open.
- Dec 14: Review jars now closes the sheet and scrolls/focuses a real category group heading instead of the boxless mobile wrapper. It clears search and reveals the active groups; the current period and wallet do not change.
- Dec 14 quick-cover preview: when a current-month spending jar is negative and a same-scope spending jar can cover it without touching unpaid bills, stage that move directly in Rebalance. Save still checks live balances. The overall shortfall remains separate.
- Dec 14 action-first follow-up: a Joined funding gap opens the current month’s funding choices from Home, Budget or Rebalance. A confirmed agreement can be increased by the live gap using its existing split, with editable amounts and explicit confirmation. This revises the plan only; it does not move cash. The calculation remains secondary.
- Dec 14: Rebalance also offers a direct source, destination and amount. A single reduction can be turned into a paired move before confirmation; the review says whether the destination is covered or still needs money.
- R03/R04 follow-up: opt in only the compact Bills month popover and the short More actions menu to the existing frosted Glisse preset with solid reduction/failure fallback. Inputs, filters, list content, and the sheet stay matte. Both popovers stayed in bounds at 320px in sample Chrome. This is not a full-app material audit.

- Dec 10 iPhone follow-up (preview only): Contributions now follows one amount and one action; payment details house line items and agreement editing. Shortfall puts resolution before the calculation. Both mobile sheets fit their collapsed content, preserve their existing data/transfer flow, and use the approved matte content and glass close button. Sample Chrome: 390px light and 320px dark, disclosure keyboard controls, partner retained across months, and focus returned from transfer. Private physical iPhone review and production approval remain open.

- Rebalance follow-up: use the simple title/close treatment and a flat scope/pool summary. Keep the editable amount and slider in the same scrolling region, with Apply directly below on phones, not pinned away from its controls. This is a local candidate; other screens and financial behavior are unchanged.

## Core access and capture

| ID | Pri | State | Outcome and acceptance | Start points | Source |
|---|---|---|---|---|---|
| R01 | P1 | todo | Contributions have a visible direct mobile entry outside account details, including when nothing is due. Show agreed, paid and remaining amounts for the selected scope/month; preserve unknown/loading/error states and the existing contribution flow. Verify on iPhone. | `HomeScreen.tsx`, `ContributionDetails.tsx`, `app/page.tsx` | C18, I1 |
| R02 | P1 | todo | A bill paid through an expense logged elsewhere can be explicitly linked/acknowledged for the correct occurrence without creating a second expense or double-counting money. Review existing payment model first; retain transaction identity, partial/multiple-payment semantics and safe retry behavior. Test repeat submission, mismatched account/category/period and unlink/edit behavior. | `BillsSection.tsx`, `app/api/bills/route.ts`, `lib/bills.ts`, `docs/due-bills-feature-spec.md` | C7 |
| R08 | P2 | todo | Quick add saves an unprocessed note with minimal friction; notes survive reopening and can be found, reviewed, edited and removed. Clearly distinguish notes from posted transactions; exclude them from financial totals. Choose durable storage before implementation. Future natural-language/AI conversion produces reviewable drafts and requires explicit saving, never automatic posting. AI processing is a later phase, not a prerequisite for note capture. | `AddTransactionSheet.tsx`, `TypeItComposer.tsx`; decide inbox entry/storage | I3 |

## Shared material and controls

- **Dec 11 consistency follow-up (verify):** Isolated main-equivalent candidate. Shared close/material and keyboard shell, Reflect transaction types and month-range draft, Bills view switch, and Rebalance estimate preview. See candidate evidence before accepting across R03–R05/R10/R18; leave existing unrelated work and financial behavior unchanged. No deployment or physical iPhone acceptance.

- **R18 Reflect follow-up, Dec 10 (verify):** Owner approved fixed underline tabs for Spending and Activity. Preserve the dock, period picker, filters and financial data; verify both tab states, keyboard activation and the iPhone safe area. Confirm production before closing; no change to full R18 status.

- **R03/R04 sheet-material pass, Dec 7**: standardize the visible close action with the Savyy glass material and opacity fallback. Sheet controls, attached pickers, camera, and primary actions stay matte/solid. Preserve decisions, focus, activation, and dismissal; installed iPhone verification remains open.

- **R18 mobile material slice, Dec 7** (Marshmallow, `review/savyy-glisse-finance`): port Savyy's Glisse 1.0.2 optics to the mobile dock and Add control without changing navigation destinations or financial content. This is not full R18 acceptance; keep iPhone PWA visual and touch verification open. The owner confirmed the upgraded material on iPhone and requested a compact, centered icon-only dock; the follow-up aligns that geometry while leaving desktop unchanged. Latest iPhone feedback: include Add in the same centered material as a button, not a tab, and restore compact matte Spending/Activity chips. Follow-up: keep the genuine frosted Glisse capsule but replace the phone dock’s magnifying/drag lens with a constant-size 150ms selection. Disable ledger refraction only for that capsule; keep keyboard, touch, Add, and the opaque fallback.

| ID | Pri | State | Outcome and acceptance | Start points | Source |
|---|---|---|---|---|---|
| R03 | P1 | todo | Audit every calendar, account/category/target picker, menu and other reading panel. Background text must not remain readable or warp across foreground content. Reuse the local large-panel preset, strengthen coverage where needed, avoid nested glass, and verify both themes plus iPhone Safari. Keep compact decorative glass separate from reading surfaces. | `PickerPopover.tsx`, `ui/liquid-glass.css`, picker consumers | C2 |
| R04 | P1 | todo | Full-app stroke audit: buttons, icons, chips, tabs, dismiss controls and held/pressed states have no interior lines/arcs from glass rendering. Reuse the local dense-control candidate; cover surfaces beyond the already checked composer/appearance controls. Record inspected surfaces and remaining exceptions. | `ui/LiquidGlass.tsx`, `ui/liquid-glass.css`, `globals.css` | I2, previous local feedback |
| R05 | P2 | todo | One shared button/chip system owns material, geometry and primary/secondary/quiet states. Account/category/date chips match in equivalent contexts; Category Expense/Fund/More actions and Budget Rebalance use the intended glass treatment. Account actions lose isolated blue/green fills; color differences must have semantic justification. Rebalance is clearly discoverable. Audit callers for inline background/border overrides; preserve pressed/disabled/focus/accessibility fallbacks. | `TransactionPickers.tsx`, `DatePicker.tsx`, `CategoryDetailsSheet.tsx`, `AccountDetailsSheet.tsx`, Budget toolbar, shared styles | C6, C12, C16, C22 |
| R06 | P2 | todo | Audit all account representations, not just the selected composer chip: option lists, headers, details, transfers, income, AI drafts and summaries use the existing account-type artwork resolver. Raw account-page emoji never render as account UI. Preserve category artwork and stored Notion icons. | `lib/category-icons.ts`, account consumers; local composer/options candidate | C4, account list in C2 |
| R17 | P3 | todo | Due bills and equivalent subsection headings share one readable, slightly larger type role. Audit all screens for consistency without enlarging metadata or flattening the heading hierarchy. | shared headers, `globals.css`, `BillsSection.tsx` | C19 |
| R20 | P2 | verify | Accept the remaining previous local fixes: Type it control material, glass dismiss buttons, unframed mascot scope picker, and less crowded balance check with visible errors and accessible secondary actions. Reuse the candidate, verify against current design, then record release evidence. R07 may supersede the Type it placement; do not ship two competing mode controls. | local changes/reviews described above | previous local feedback |

## Composer and AI modes

| ID | Pri | State | Outcome and acceptance | Start points | Source |
|---|---|---|---|---|---|
| R07 | P2 | todo | Provide a clear shared way to switch manual/AI entry in both Expense and Income. Replace the isolated pen affordance; Rebalance hides its AI section by default and reveals it only in AI mode, with a way back. Manual and AI editors never occupy the view simultaneously; switching preserves drafts. User requested a sparkle mode button: this is an explicit exception to the older no-sparkles rule, not permission for decorative sparkle UI. Give the switch a clear accessible name/state. Processing remains explicit, with data disclosure before sending and review before any save/apply. | `AddTransactionSheet.tsx`, `TypeItComposer.tsx`, `RebalanceSheet.tsx`, `ui/icons.tsx` | C1, C5 |
| R09 | P2 | todo | Remove the custom keypad and its Show keypad control completely; retain native numeric/expression input. Move Repeat to the pre-save step for eligible expenses, not the initial entry view; preserve recurring-bill behavior, edit rules and validation. Do not silently remove a selected repeat setting. | `AddTransactionSheet.tsx`, transaction submission flow | C3 |

## Reminders

| ID | Pri | State | Outcome and acceptance | Start points | Source |
|---|---|---|---|---|---|
| R23 | P2 | verify | Opt-in Saturday 10:00 GMT Balance check reminder. Opens Accounts without exposing balances on the lock screen. Local types, 745 unit tests, and mocked browser opt-in/opt-out plus Accounts deep link passed. On feat/weekly-balance-reminder; production still requires the dedicated Supabase migration, VAPID secrets and real Home Screen iPhone verification. | Settings, weekly balance reminder API, service worker | Dec 15 request |

## Bills

| ID | Pri | State | Outcome and acceptance | Start points | Source |
|---|---|---|---|---|---|
| R10 | P2 | todo | Calendar communicates Due/Paid/Skipped states. List is explicitly expandable or selectable as an alternative; do not show the full calendar and full list together by default. Preserve date/period navigation, filtering, overdue meaning, accessible state labels and access to every bill. | `BillsSection.tsx`, bill calendar/filter styles | C10 |
| R11 | P3 | todo | Add bill is a plus-only control with its existing accessible Add bill name, tooltip where appropriate and 44px target. | `BillsSection.tsx` | C8 |
| R12 | P3 | todo | Bill artwork is larger within calendar cells, while the day, state and multiple-bill cases remain legible and unclipped at phone widths and larger text. | calendar artwork in `BillsSection.tsx` | C9 |

## Details and navigation

| ID | Pri | State | Outcome and acceptance | Start points | Source |
|---|---|---|---|---|---|
| R13 | P2 | todo | Category details initially show one meaningful number; tapping it reveals allocated/planned/spent breakdown, with keyboard/VoiceOver access and an obvious collapse path. Remove verbose “X% of plan used”; use red for the used/spent indicator as explicitly requested, while preserving numeric accessibility and distinction from errors/overspend. Record this scoped exception to the previous neutral-consumption rule. | `CategoryDetailsSheet.tsx`, `design.md` | C13, C14 |
| R14 | P3 | todo | Remove redundant “Net spending across N transactions”/equivalent prose from spending details while retaining useful totals, period and transaction list; preserve a necessary accessible description if removing text loses meaning. | `ReflectScreen.tsx` | C11 |
| R15 | P2 | todo | Opening Check balance presents one active mobile panel, not account details plus another visible sheet stacked over it. Closing/back returns to the correct account context and focus; preserve drafts and operation guards. Audit similar nested flows rather than only hiding a backdrop. | `AccountDetailsSheet.tsx`, `ui/BottomSheet.tsx`, calling state in `app/page.tsx` | C15 |
| R16 | P2 | todo | Negative unassigned amount becomes a concise tappable summary consistent with the app's fact/summary pattern, with clear meaning and a relevant review destination. Preserve signed value, currency, scope, and distinction between unassigned budget and account cash/debt. | `AccountDetailsSheet.tsx`, existing summary/fact primitives | C17 |
| R18 | P2 | verify | Make the three-destination phone navigation narrower while preserving comfortable targets, Add placement and a single Glisse surface. User offered a fourth destination as an alternative, not an instruction to invent one; consider it only if existing product structure justifies it, and coordinate with R01/R08. | `BottomNav.tsx`, `.phone-nav-*` and nav layout styles | C20 |
| R19 | P3 | todo | Budget gets a destination-specific icon distinct from the filter sliders used elsewhere. Keep one icon family, accessible tab names and selected states. | `BottomNav.tsx`, `ui/icons.tsx` | C21 |

## Carried forward

Preserved from the previous roadmap. Do not treat old architectural assumptions or past measurements as current behavior.

| ID | Pri | State | Outcome and acceptance | Context |
|---|---|---|---|---|
| L01 | P2 | verify | Revalidate actual iPhone cold/warm loading and slow/failing-read recovery against the current Notion + Supabase mirror architecture before proposing more caching. Preserve complete totals, freshness and write coordination. | Dec 7: scoped launch pass applies the chosen theme before paint and makes the initial Home placeholders static. Type check, 22 targeted tests, three Chromium theme combinations, and the slow-read Retry passed. Dec 7 follow-up: account-bound last-good overview during a reopen; monthly figures no longer wait for runway history. Three paired Chromium samples: first Joint plan 3.88s → 1.70s on reopen and 3.83s → 3.22s cold. Signed-in mirror job health and installed iPhone timing remain open. Replaces the obsolete Notion-only “Faster loads” proposal; use `docs/performance-improvements.md` and `docs/notion-supabase-migration.md`.  Local L01 follow-up (Dec 9): live monthly reads took 1.15s with repayment history vs 0.40s month-only (three observations each). Stage month totals ahead of repayment calculations. Keep budget allocation and contribution figures gated on the full read. Production rollout and installed iPhone acceptance remain open. |
| L16 | P2 | verify | Keep saved Home amounts and Due bills readable while refresh runs. Show one quiet pending status and reserve Retry for failed reads. Restore the Joined account card’s full outline in light and dark without changing transaction rows. Center Joint plan with layout, not a button transform, so pressing or Reduce Motion cannot overlap the mascots. | Dec 13 installed-iPhone screenshots. Physical iPhone retest pending. |
| L17 | P2 | verify | Keep mobile Settings Back below the system’s top-edge effect regardless of display mode; preserve desktop spacing, focus, and navigation history. | Dec 13 installed-iPhone screenshot; physical retest pending. |
| L18 | P2 | verify | Unify Home account cards across Joined and the personal modes. One card fills the row with the same Apple-inspired finish; two use Apple-inspired tiles only when space and amounts allow; otherwise retain the peeking swipe rail. Use the same amount hierarchy and artwork position without touching the Home budget hero. Show the existing Wife account shortcut to Anas as requested; no reciprocal change or new access permissions. No placeholder. | Dec 13 Home screenshot. |
| L19 | P2 | verify | Keep Overview and History separate. From Home, unify account art, name and exact balance; the switcher stays within the current scope and is hidden during balance checks. Preserve write flows and ledger semantics; verify focus, narrow layout and reduced motion. | Dec 13 two-screen account audit: [patterns and references](design-references/account-details-audit.md). |
| L02 | P3 | todo | Check whether the phone plan sheet still needs the desktop's “spent so far” hint; add only if it helps the current flow. | Previous smaller follow-up; verify current behavior first. |
| L03 | P2 | todo | Verify real-iPhone modal scroll locking, nested-sheet dismissal, focus and keyboard/safe-area behavior. | Previous smaller follow-up; coordinate with R15. |
| L04 | P3 | todo | Review Reflect's desktop recap sentence in its current layout; remove redundancy without losing financial meaning. | Previous smaller follow-up. |
| L05 | P3 | parked | Settled-month keepsake receipt, distinct from the already implemented saved-plan confirmation. Trigger once after the last settlement line is marked sent; retain later View receipt access in Reflect. One text-only screen: month, top four spending categories + remainder, actual total/plan/variance, partner contributions, advances repaid, two signatures. Paper/monospace is a documented exception; reduced motion fades. Decide drawn vs tap signatures, persistence and image export before building. | Existing idea and `docs/design-references/receipt/concept.md`; no category artwork in saved/shared receipt under the recorded asset constraint. |
| L06 | P3 | parked | Pull Home hero down to reveal an insight-only daily brief: pace, next bill and Joint obligations. Keep actionable facts visible outside the brief. Decide interaction with pull-to-refresh; require a discovery hint, non-gesture alternative and reduced-motion behavior. Inline mascot sentence concept remains deferred here. | Previous daily-brief idea. |
| L08 | P2 | verify | Explain future Couple planning estimates on Home. Name the month and indicate when the displayed amount requires new contributions. Keep overspending actionable and omit nonpositive estimates. Verify the month-end Home card after release. | `app/components/HomeScreen.tsx`, `app/page.tsx` | 326 MAD December planning copy, 2026-11-30 |
| L09 | P2 | verify | Suppress spending warnings at 1 MAD or less and round larger displayed excesses down. Keep the mascot palette when over budget. Verify web Home, Budget and Reflect without altering ledger precision or save checks. | `app/components/category-status.ts`, `app/components/grain/LightMascot.tsx` | Overspending display feedback, 2026-11-30 |
| L11 | P2 | verify | Scroll the phone plan through all categories without moving the sheet or background. Keep drag dismissal on the handle and tap dismissal on Close. Touch-emulated Chromium passed; verify on a physical iPhone before release. | Mobile planning feedback, 2026-12-02. |
| L12 | P2 | verify | Desktop Home shows “No budget assigned” in place of the spending percentage when the budget is zero or absent. Keep the recorded spend and applicable overspend visible. Preserve the percentage for positive budgets. Match the Joint plan label backing to the Balance card in both themes while preserving the curve gap. | December 3 localhost audit, IC-10 and IC-06. Type check passed. Chromium fixture passed at 1440 × 900 in light and dark for zero assigned, and in light for absent and positive assigned. The 390 × 844 dark Home and contribution entry passed. Release acceptance pending. |



| L13 | P2 | verify | Production iPhone setup with one-time Scriptable import, authenticated device approval, a read-only weekly spending widget and opt-in due/next-day bill alerts. Verify the approved Vercel project, storage, and device flow before enabling. | December 3 request. Branch `codex/finance-pwa-companion`. Local production build and 758 tests passed. Isolated Chromium verified import, binding, approval, chart, drill-through and revocation. Production configuration and physical iPhone acceptance pending. [Rollout and porting guide](pwa-companion.md). |

| L14 | P2 | verify | Make tab switching continuous: restore Home, Budget and Reflect scroll; preserve Reflect’s active view and keep last loaded results for the selected period during refresh. Verify cold and warm navigation, slow and failed reads, keyboard navigation and installed iPhone behavior. | Dec 7 Finance navigation feedback. Type check, 46 targeted tests, and sampled Chromium runs at 390/320/1200px passed (including a delayed and failed read and keyboard navigation). Dec 8 tap-latency follow-up: commit the mobile selection separately and allow a frame before the destination render. Verify immediate selection under render pressure, latest-tap wins, keyboard focus, Add, and Reduce Motion. Do not change dock material. Installed iPhone check remains open. |

| L15 | P2 | verify | Collapse unused space between the mobile Home overview and Due bills. Preserve real summaries, partner controls, artwork, the desktop layout, and bill rows. Verify compact, populated, and loading states and recheck on iPhone. | Dec 7 Home spacing feedback; Mobbin stacked-list reference. |

### L03 Add Expense keyboard slice (verify)

Keep the existing composer, decimal input and guards. In its manual form, anchor the existing matte sheet to the mobile visual viewport while the keyboard is present and put the existing submit action outside its scrolling fields. Restore focus to the dock Add after dismissal, including Safari taps. Local fixture verification: TypeScript passed; WebKit and Chromium passed at 390×844 light and 320×720 dark with Reduce Motion, simulating the panned keyboard viewport; no transaction writes. Full suite: 768 passed, 5 skipped, 2 Casablanca date assertions reproduced on the unchanged live baseline. Physical iPhone Safari and Home Screen acceptance remains open.

### Edit recorded expenses from account and category Activity (verify)

Keep the existing editor above the originating activity view; dismissing it leaves the view, month and scroll intact. Account Activity also supports normal income. Category expenses hand off only the canonical transaction from the existing query. Transfers, funding and repayment rows keep their existing behavior. Verified in WebKit and Chromium at 390×844 with sample data: touch and keyboard activation, nested focus and scroll return, same-list refresh, and the original category/ledger account surviving a delayed catalog refresh. Eight targeted regression tests and TypeScript passed. No release or physical iPhone acceptance yet.

Dec 16 L01 reopen candidate: the iPhone owner reports Safari opens quickly and the installed Home Screen app shows a prolonged black screen before the normal skeleton. The current worker goes to network before serving even previously saved JS/CSS. Try the cache first for same-origin fingerprinted immutable Next.js JS/CSS only; leave documents, sessions, financial reads and writes on the network. Six worker tests passed; in a controlled bench an already-cached stylesheet bypasses the 700 ms simulated fetch. This is not an iPhone startup measurement. No splash change in this branch. Verify in a private iPhone installation after worker update, with first-ever install and warm-cache relaunch separate, before release or acceptance.

Dec 14 local L01/L14/L15/L16 follow-up on `fix/december-loading`: Reflect loads its period ledger independently of the spending comparison. Personal Home labels the remaining category balance as including savings and removes the extra bottom bill margin in Hubby. Device and production acceptance remain open.

Dec 14 iPhone follow-up: current Joined Budget shows the jar total from the signed-in ledger before the slower contribution read. Funding actions stay gated on the complete read. Joined Home labels its saved plan in place instead of adding a separate updating row.

## Done

No item from this intake has shipped/accepted completion evidence yet. Move completed rows here with their stable ID, outcome and commit/verification/release references; future agents must not pick them again.

## Joined Home color and layout (verify)

- Dec 15: Owner approved the [private before/after preview](https://finance-color-layout-review.smokytortoise129.chatgpt.site) for production. Apply only to Joined Home: cool matte account card, muted blue section actions, tabular right-aligned amounts, and spacing instead of dividers in the due-bill list. The cards, mascots, dock and financial behavior are unchanged. Verify the production deploy and physical iPhone separately.

Dec 17 L14 follow-up, local-only: current Budget rows can paint from the confirmed category catalog while the spending report finishes. Do not fill unknown monthly columns with zero or enable allocation actions early. The dock gives immediate feedback without waiting for rows, and superseded switches cannot win. Rapid retargeting, scroll, keyboard and the physical iPhone Home Screen remain explicit verification gates before release. Current-month allocation refresh also no longer waits for optional 28-day runway tips.
