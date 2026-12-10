"use client";

import { Tabs } from "@base-ui/react/tabs";

export const REFLECT_VIEWS = [["spending", "Spending"], ["activity", "Activity"]] as const;

/** shadcn/ui's line-tab pattern, with Finance's existing Base UI primitive and tokens. */
export function ReflectViewTabs() {
  return (
    <Tabs.List className="reflect-hero-switch" aria-label="Reflect view" activateOnFocus>
      {REFLECT_VIEWS.map(([key, label]) => (
        <Tabs.Tab key={key} value={key} className="reflect-view-tab">{label}</Tabs.Tab>
      ))}
    </Tabs.List>
  );
}
