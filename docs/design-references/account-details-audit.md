# Account details: Hubby Overview and History
13 Dec 2026 · Audit of the two owner-supplied iPhone screenshots

The permanent hierarchy is **account identity → choose view → act or inspect**. The sheet is still entered from Home for an account-specific task. This is not a dashboard, a full-screen Settings replacement, or a change to ledger values.

| Basic component | Finding against the playbook and patterns | Decision |
|---|---|---|
| Bottom sheet + grabber + dismissal | Pass. A contextual detail that is easy to dismiss belongs in a sheet. The compact matte shell, 44 px close control and one consistent material are already recognizable. | Keep the shared sheet, close, drag, depth and solid fallback. No new blur. |
| Header + thumbnail + title/subtitle | Pass. Name and type explain what is open; the small card art gives it identity. | Keep the app’s account illustration and typography. It is content, not a second button. |
| Paired views / segmented navigation | Fail. A single History pill looks like a filter but swaps the view; the alternative is implicit. | Two labeled Base UI tabs with Finance’s existing Reflect underline. Tabs are siblings, not new pills, and no moving indicator is introduced. |
| Summary number + metadata | Partial. The large figure is the right hero but “Current balance” can read like a bank feed. A negative value depended on color alone. | “Recorded balance” with its signed, exact figure; quiet unassigned amount underneath. It stays on Overview, not repeated on History. |
| Quick-action group | Partial. Three neutral tiles work as peers, but contributions pushes them away from the amount they act on. | Move money, Add income and Check balance sit directly under the balance, before contribution details. Preserve the optional Fund a category picker, targets and hit areas. |
| Disclosure row | Pass as interaction, misplaced in hierarchy. The chevron correctly promises a destination, not a toggle. | Keep Monthly contributions as a secondary row on Overview only. |
| Date picker / filter | Partial. Calendar chip is a valid trigger, but the second period-looking label competes with it. | Use existing text MonthPicker in the History heading. Chart, totals and top categories all consume the same selected month. |
| Time-series chart | Fail. First digits are cut off, current-month x-axis can show only “1”, smooth curves imply undocumented movement, and older zero-based traces look like balances. | Reserve axis gutters; show start, midpoint and end ticks; use stepped daily changes. Label past/unknown-opening dates as net movement. Explicit loading, empty, failed and retry states. |
| Money in/out/net metrics | Fail when the user switches month. They can describe the Home month rather than what's plotted. | One same-period definition list; only net gets extra weight. No stat cards, animated count-up or three borders. |
| Activity rows and category list | Partial. Shared transaction anatomy is good, but repeated dates add noise and the dates are far from the names. History's category bars lack an explicit spend context. | Date groups above the same editable rows. Transfer directions are named and signs remain visible. “Top spending categories” with amounts; bars compare these categories, not funding or budget completion. |

## References checked
- [Mobbin Bottom Sheet](https://mobbin.com/glossary/bottom-sheet), [Segmented Control](https://mobbin.com/glossary/segmented-control), [Card](https://mobbin.com/glossary/card), [chart examples](https://mobbin.com/explore/mobile/screens/charts), and [Apple Charts](https://developer.apple.com/design/human-interface-guidelines/charts). The distinction is between switching content, taking an action, and opening a detail.
- [shadcn/ui Tabs](https://ui.shadcn.com/docs/components/tabs), [Item](https://ui.shadcn.com/docs/components/base/item), [Button Group](https://ui.shadcn.com/docs/components/button-group), [Chart](https://ui.shadcn.com/docs/components/chart) and [Animate UI Base UI Tabs](https://animate-ui.com/docs/primitives/base-ui/tabs). The repo already has the Base UI tabs and Recharts primitives; preserve those and the shared rows.
- [affectUI Stat Card](https://www.affectui.com/components/stat-card) and [21st.dev Stat Card](https://21st.dev/@aadixc0de/components/stat-card) inform clean label/value separation. No boxed stat-card treatment is necessary inside this data sheet.
- Consulted the remaining playbook shelf for alternatives: [Libraries.dev](https://libraries.dev/), [Motion Primitives Animated Background](https://motion-primitives.com/docs/animated-background), [Cult UI Halo Segmented](https://www.cult-ui.com/docs/components/halo-segmented), [React Bits](https://reactbits.dev/), [Aceternity Tabs](https://ui.aceternity.com/components/tabs), [Magic UI](https://magicui.design/docs/components). No new dependency, animated background, hover treatment, or glass chart improves these actions. The existing Reflect pattern is the better match.

## Follow-up: compare income and spending without waiting for a second monthly read
- Reused the installed Recharts primitives. [Apple Charts](https://developer.apple.com/design/human-interface-guidelines/charts) and [shadcn Chart](https://ui.shadcn.com/docs/components/chart) inform paired weekly bars on one scale, clear series labels, and exact values on focus. Transfers stay in the ledger-flow totals, not either series. The chart remains matte, without animated bars or additional cards.
- The Home monthly report already includes the complete ledger for that month. Use it for the first render, not the capped recent activity list. Other months read only the selected account and retain loaded results while the sheet stays open.

## Follow-up: Home accounts
- [shadcn Item](https://ui.shadcn.com/docs/components/base/item) is the better interaction model than a stat tile: artwork and label lead to an account, one trailing figure is dominant inside the row, and the chevron promises the detail. [affectUI Stat Card](https://www.affectui.com/components/stat-card) is a hierarchy reference, not a new outer card or dependency.
- Stack separate matte account cards with a small gap, checking before savings. Each has a full outline and opens directly. No “Recorded balance” subtitle, aggregate, or intermediate list. Preserve exact visible cents, quiet currency, a distinct unavailable state, and the app's existing scope/access, hero and account actions.

## Follow-up: Rebalance context
- Reuse the existing wallet-scope art as a static, named avatar, never a new control. The number being edited stays the hero. Unassigned is live supporting context (12px label, 20px tabular amount); it remains noticeably smaller than the amount being edited. An actual over-assignment still has danger text and a distinct label.

## Home → Account carousel
- The merchant-row reference uses a **peeking carousel**: one wide card is readable, with the edge of another as a swipe cue. See [Mobbin Carousel](https://mobbin.com/glossary/carousel), [shadcn Carousel sizing](https://ui.shadcn.com/docs/components/base/carousel#size), and [Aceternity Apple Cards Carousel](https://ui.aceternity.com/components/apple-cards-carousel).
- Keep our matte account buttons and typography. One account fills the row. Multiple accounts use native swipe and scroll snapping on phone; wider screens fit two cards side by side. Tab focus reveals clipped cards and each card still opens its own account. No autoplay or new dependency.

### Account carousel: visual hierarchy
- [Aceternity's Apple Cards Carousel](https://ui.aceternity.com/components/apple-cards-carousel) informs a deliberately composed card, not a list row made wider. Keep Finance's artwork, swiping and controls, and use a solid account-specific tint, a larger balance and space for the illustration. Only the preview of the next card is allowed into the phone's outer gutter; when revealed, the card snaps back to that inset. No motion that delays access, extra glass, or change to single-account cards.

### Account carousel: glass rim
- The requested glass-like finish is a one-pixel static rim with a highlight and low edge. The plate behind the amount stays opaque; the account rail adds no blur, optical filter, or new material to navigation. Default matte borders remain for unsupported browsers, forced colors, and reduced transparency.

### iPhone rail and funding follow-up
- Reserve the shared minimum card height on both the horizontal scroll rail and each card item; only horizontal scrolling is permitted. Preserve the side peek, rim, and no-arrow carousel. Mobile browser checks cannot substitute for the installed iPhone Home Screen after a swipe.
- Use the existing matte disclosure pattern for funding. Choices expand inline at sheet width, so Activity and Monthly contributions move down instead of being covered. The selected category and account IDs and all eligibility and save rules stay unchanged. In an already scoped personal view, omit redundant owner names unless removing them would create ambiguous choices.
