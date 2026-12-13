import { describe, expect, it } from "vitest";
import type { Account } from "../app/components/app-types";
import { canShowHomeAccountTiles, homeAccountLabel, homeAccountsFor, homeAccountScopeFor, homeAccountViewer } from "./home-accounts";

const account = (id: string, label: string, type = "Checking"): Account =>
  ({ id, label, type, icon: "", balance: 100, readyToAssign: 0 });
const joined = account("joint", "Joined", "Joined");
const anas = account("anas", "Hubby");
const saved = account("save", "Saving", "Savings");
const salma = account("salma", "Wife Checking");
const fixtures = [saved, joined, salma, anas, account("unknown", "Unowned")];

describe("Home account access", () => {
  it("shows own cards and allows the requested Anas-to-Wife shortcut", () => {
    expect(homeAccountScopeFor("anas", "salma")).toBeNull();
    expect(homeAccountScopeFor("salma", "anas")).toBe("salma");
    expect(homeAccountsFor(fixtures, homeAccountScopeFor("salma", "anas"))).toEqual([salma]);
    expect(homeAccountScopeFor("anas", null)).toBeNull();
    expect(homeAccountScopeFor("salma", null)).toBeNull();
    expect(homeAccountsFor(fixtures, homeAccountScopeFor("anas", "anas"))).toEqual([anas, saved]);
    expect(homeAccountsFor(fixtures, homeAccountScopeFor("salma", "salma"))).toEqual([salma]);
  });
  it("does not use unsigned or ambiguous identity hints", () => {
    expect(homeAccountViewer(null)).toBeNull();
    expect(homeAccountViewer({ name: "Salma" })).toBeNull();
    expect(homeAccountViewer({ name: "Unknown", email: "guest@example.invalid" })).toBeNull();
    expect(homeAccountViewer({ name: "Anas", email: "salma@example.invalid" })).toBeNull();
    expect(homeAccountViewer({ name: "Salma", email: "guest@example.invalid" })).toBe("salma");
  });
  it("keeps Joined shared, excluding personal and unowned cards", () => {
    for (const viewer of ["anas", "salma", null] as const) {
      expect(homeAccountsFor(fixtures, homeAccountScopeFor("joint", viewer))).toEqual([joined]);
    }
    expect(homeAccountsFor([joined], "salma")).toEqual([]);
  });
  it("allows tiles for exactly two balances that can fit without dropping cents", () => {
    expect(canShowHomeAccountTiles([{ balance: 2379.25 }, { balance: 73600.99 }])).toBe(true);
    expect(canShowHomeAccountTiles([{ balance: null }, { balance: 719 }])).toBe(true);
    expect(canShowHomeAccountTiles([{ balance: 1 }])).toBe(false);
    expect(canShowHomeAccountTiles([{ balance: 1 }, { balance: 2 }, { balance: 3 }])).toBe(false);
    expect(canShowHomeAccountTiles([{ balance: -1234567.99 }, { balance: 2 }])).toBe(false);
    expect(canShowHomeAccountTiles([{ balance: NaN }, { balance: 2 }])).toBe(false);
  });
  it("displays compact labels without changing the ledger labels", () => {
    expect(homeAccountLabel(joined, "joint", false)).toBe("Joined account");
    expect(homeAccountLabel(salma, "salma", false)).toBe("Checking");
    expect(homeAccountLabel(anas, "anas", true)).toBe("Checking");
    expect(salma.label).toBe("Wife Checking");
  });
});
