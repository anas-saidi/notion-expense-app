import React, { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShortfallBreakdown } from "./ShortfallBreakdown";

vi.mock("./ui/BottomSheet", () => ({ BottomSheet: ({ children }: { children: ReactNode }) => children }));
afterEach(() => vi.unstubAllGlobals());

const initial = {
  open: true, onClose: vi.fn(), month: "2026-12", amount: 89, joint: true,
  parts: [{ label: "Joint jars hold", amount: 2089, sign: -1 as const }],
  fixes: [
    { label: "Review joint jars", kind: "jars" as const, onClick: vi.fn() },
    { label: "Record transfer to Joined", kind: "transfer" as const, onClick: vi.fn() },
    { label: "Cover a jar", kind: "rebalance" as const, onClick: vi.fn() },
    { label: "View expected contributions", kind: "contributions" as const, onClick: vi.fn() },
  ],
};
const shares = { anas: .65, salma: .35 };
const targets = { anas: 57.85, salma: 31.15 };
function render(props: Partial<React.ComponentProps<typeof ShortfallBreakdown>>) {
  vi.stubGlobal("React", React);
  return renderToStaticMarkup(React.createElement(ShortfallBreakdown, { ...initial, ...props }));
}

function expectNoJoinedDetours(html: string) {
  for (const fix of initial.fixes) expect(html).not.toContain(fix.label);
}

describe("Joined warning opens the fix directly", () => {
  it("prefills the two new amounts and shows Confirm without another open-editor tap", () => {
    const html = render({ funding: { shares, targets, gap: 89, onSaved: vi.fn() } });
    expect(html).toContain("Cover the 89 MAD gap");
    expect(html).toContain("New monthly contributions · December");
    expect(html).toContain("Why 89 MAD?");
    expect(html).not.toContain("How this is calculated");
    expect(html.indexOf("Why 89 MAD?")).toBeLessThan(html.indexOf("New monthly contributions"));
    expect(html).not.toContain("Other ways");
    expect(html).not.toContain("Still needed");
    expect(html).not.toContain(">Cancel<");
    expect(html).toContain("57,85");
    expect(html).toContain("31,15");
    expect(html).toContain(">Confirm new amounts<");
    expect(html).toContain(">Reduce allocations<");
    expectNoJoinedDetours(html);
    expect(html).toContain("No bank transfer.");
  });
  it("shows a refresh action instead of an unverified confirmation", () => {
    const html = render({ onRefreshFunding: vi.fn() });
    expect(html).toContain("Refresh funding amounts");
    expect(html).not.toContain(">Confirm new amounts<");
    expectNoJoinedDetours(html);
  });
  it("explains when no verified fix is available without suggesting unrelated actions", () => {
    const html = render({});
    expect(html).toContain("verify a change that covers this gap");
    expect(html).not.toContain("Confirm new amounts");
    expectNoJoinedDetours(html);
  });
  it("keeps the separate personal funding options", () => {
    const html = render({ joint: false, parts: [], fixes: [{ label: "Review savings account", onClick: vi.fn() }] });
    expect(html).toContain("Review savings account");
  });
});
