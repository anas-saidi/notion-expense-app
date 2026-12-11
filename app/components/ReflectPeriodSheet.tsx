"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { reflectPreset, type ReflectPeriod } from "./reflect-utils";
import { Button } from "./ui/Button";
import { SingleSelectMenu } from "./ui/SingleSelectMenu";
import { ChevronLeftIcon, ChevronRightIcon } from "./ui/icons";
import { SheetFooter } from "./ui/SheetLayout";
import { BlurScrollArea } from "./ui/ProgressiveBlur";
import "./reflect-period.css";

const PRESETS = [
  { value: "month", label: "This month" }, { value: "3", label: "Last 3 months" },
  { value: "last-month", label: "Last month" }, { value: "6", label: "Last 6 months" },
  { value: "12", label: "Last 12 months" }, { value: "year", label: "This year" },
  { value: "last-year", label: "Last year" }, { value: "all", label: "All time" },
] as const;
type Preset = typeof PRESETS[number]["value"];

const shortMonth = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const namedMonth = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const monthId = (year: number, offset: number) => `${String(year).padStart(4, "0")}-${String(offset + 1).padStart(2, "0")}`;
const asDate = (value: string) => new Date(`${value}-01T12:00:00Z`);
const described = (value: string) => namedMonth.format(asDate(value));

export function ReflectPeriodEditor({ period, max, onApply }: {
  period: ReflectPeriod;
  max: string;
  onApply: (period: ReflectPeriod) => void;
}) {
  const yearMax = Number(max.slice(0, 4));
  const [year, setYear] = useState(Number((period.end || max).slice(0, 4)));
  const [cursor, setCursor] = useState(Number((period.end || max).slice(5, 7)) - 1);
  const [draft, setDraft] = useState(period);
  const [pickingEnd, setPickingEnd] = useState(false);
  // Duplicate presets can describe the same months (for example This year and
  // Last 3 months in March); only one uses the selected visual state.
  const getPreset = () => PRESETS.find(p => {
    const range = reflectPreset(p.value, asDate(max));
    return range.start === period.start && range.end === period.end;
  })?.value ?? null;
  const [chosenPreset, setChosenPreset] = useState<Preset | null>(getPreset);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const maxIndex = (y: number) => y === yearMax ? Number(max.slice(5, 7)) - 1 : 11;
  const showYear = (y: number, index = cursor) => {
    const nextYear = Math.min(yearMax, Math.max(1, y));
    setYear(nextYear); setCursor(Math.min(index, maxIndex(nextYear)));
  };
  const choosePreset = (preset: Preset) => {
    const range = reflectPreset(preset, asDate(max));
    setChosenPreset(preset); setDraft(range); setPickingEnd(false);
    const end = range.end || max;
    showYear(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1);
  };
  const chooseMonth = (next: string) => {
    setChosenPreset(null);
    if (!pickingEnd) { setDraft({ start: next, end: next }); setPickingEnd(true); }
    else {
      setDraft({ start: next < draft.start ? next : draft.start, end: next > draft.start ? next : draft.start });
      setPickingEnd(false);
    }
  };
  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const deltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    if (!(event.key in deltas) && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? maxIndex(year) : Math.max(0, Math.min(maxIndex(year), index + deltas[event.key]));
    setCursor(next); buttons.current[next]?.focus();
  };
  const status = !draft.start ? "All time" : draft.start === draft.end
    ? described(draft.start) : `${described(draft.start)} to ${described(draft.end)}`;
  return <>
    <BlurScrollArea style={{ overflowY:"auto", overscrollBehavior:"contain" }}>
      <div className="reflect-period-presets" role="group" aria-label="Period presets">
        {PRESETS.slice(0, 2).map(preset => <Button variant="quiet" size="compact" key={preset.value}
          className="reflect-period-preset" aria-pressed={chosenPreset === preset.value}
          onClick={() => choosePreset(preset.value)}>{preset.label}</Button>)}
        <SingleSelectMenu<Preset> label="More period presets" placeholder="More presets" items={PRESETS.slice(2)}
          value={chosenPreset !== "month" && chosenPreset !== "3" ? chosenPreset : null} onChange={choosePreset} />
      </div>
      <div className="reflect-period-year">
        <button className="reflect-period-arrow" type="button" aria-label="Previous year" disabled={year <= 1} onClick={() => showYear(year - 1)}><ChevronLeftIcon size={20} /></button>
        <h3 aria-live="polite">{year}</h3>
        <button className="reflect-period-arrow" type="button" aria-label="Next year" disabled={year >= yearMax} onClick={() => showYear(year + 1)}><ChevronRightIcon size={20} /></button>
      </div>
      <div className="reflect-period-grid" role="group" aria-label={`Months in ${year}`}>
        {Array.from({ length: 12 }, (_, index) => {
          const value = monthId(year, index);
          const selected = !!draft.start && draft.start <= value && value <= draft.end;
          const edge = draft.start === value || draft.end === value;
          return <button type="button" key={index} ref={el => { buttons.current[index] = el; }}
            disabled={value > max} tabIndex={cursor === index ? 0 : -1} aria-label={described(value)}
            aria-pressed={selected} aria-current={value === max ? "date" : undefined}
            data-edge={edge || undefined} onFocus={() => setCursor(index)} onKeyDown={event => moveFocus(event, index)}
            onClick={() => chooseMonth(value)}>{shortMonth.format(asDate(value))}</button>;
        })}
      </div>
      <p className="reflect-period-hint" aria-live="polite">{pickingEnd ? "Choose an end month, or apply this month." : "Choose a preset, or tap two months."}</p>
    </BlurScrollArea>
    <SheetFooter className="reflect-period-footer">
      <p aria-live="polite">{status}</p>
      <Button variant="primary" block onClick={() => onApply(draft)}>Apply period</Button>
    </SheetFooter>
  </>;
}
