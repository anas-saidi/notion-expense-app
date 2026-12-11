# Finance UI consistency review — Dec 11

**Baseline:** production-equivalent commit `1930d428ff2d9f73ad57a59a93e82ac75692642e`. This candidate is not a deployment. No financial rules, storage calls, or real records were changed.

## Interaction contract
- The dock and scope artwork are unchanged; all three scope targets now measure 44×44. Base UI line tabs switch views; a Base UI single-select menu changes only the Reflect transaction list; Needs review is a separate task. Bill-state chips remain filters. Equivalent controls share geometry, focus and selected treatment.
- The Reflect Time period sheet adapts the 21st.dev month-range pattern using existing Finance primitives, with no additional dependency. Start and end dates are a draft until Apply. Cross-year ranges, presets, cancel, future-month disabling, and directional keyboard focus are supported.
- Sheets stay matte. One shared circular close control uses the header tint without a refractive interior rim and keeps a solid fallback. A subordinate sheet hides the parent from interaction until handback. Exiting panels stop intercepting touch immediately. Header-preserving phone sheets keep only the sheet and header interactive; the page and dock underneath are inert. The composer traps keyboard focus, and dismissing or choosing from an anchored picker restores its trigger when appropriate. Reading panels and dense select options stay opaque.
- Bills has List and Calendar tabs, a quiet month control and a separate Add bill action. Day cells do not reveal the full list on calendar entry. Short due totals include MAD inside the tappable summary; the target stays wide enough. Form content scrolls; the header and footer stay reachable.
- Rebalance previews the existing calculation (or identifies that projection is unavailable) next to Apply. An unchanged draft cannot confirm. Amounts, contributions and write operations retain the same model.

## Verification
- TypeScript, production build, and the existing source design gate passed in the candidate. The design gate's historic render snapshot is not a new device check or a human score.
- Full test run: 768 passed, five skipped, two existing Casablanca-midnight test failures reproduced on the original baseline. No calendar/funding rules were altered to make them pass.
- Fixture-only WebKit at 390×844 light and 320px dark: list select, keyboard Escape, separate review path when seeded, range preset, cross-year selection, discard and Apply, Bills List/Calendar and date-picker focus. Day controls measured 47.4×44 and 44×44; close renders without a mapped background image and switches to solid with reduced motion.
- At 320×568 with 200% root font sizing and reduced motion, found then fixed an overflowing month-list region that intercepted Apply; range and Bills interactions pass the same rerun.
- Open: independent final review, physical iPhone/Home Screen Safari, and any defects in untested flows. No live finance writes were made.

Pattern references: [Mobbin bottom sheet](https://mobbin.com/glossary/bottom-sheet), [Mobbin dropdown menu](https://mobbin.com/glossary/dropdown-menu), [Base UI Select](https://base-ui.com/react/components/select), [21st.dev month range](https://docs.21st.dev/%40haassiib/components/month-range-picker).
