"use client";

const views = [["spending", "Spending"], ["activity", "Activity"]] as const;
type View = (typeof views)[number][0];

export function ReflectViewChips({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  return (
    <div className="reflect-hero-switch" role="group" aria-label="Reflect view">
      {views.map(([key, label]) => (
        <button key={key} type="button" className="reflect-view-chip" aria-pressed={value === key}
          onClick={() => { if (key !== value) onChange(key); }}>{label}</button>
      ))}
    </div>
  );
}
