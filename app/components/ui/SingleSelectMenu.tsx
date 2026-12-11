"use client";

import { Select } from "@base-ui/react/select";
import { CheckIcon, ChevronDownIcon } from "./icons";
import "./single-select-menu.css";

/** An anchored, single-select list. Unlike a view tab or a chip, only the current value is shown. */
export function SingleSelectMenu<T extends string>({ label, value, items, onChange, placeholder = "Choose an option" }: {
  label: string;
  placeholder?: string;
  value: T | null;
  items: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return <Select.Root items={items} value={value} modal={false} onValueChange={next => { if (next !== null) onChange(next); }}>
    <Select.Trigger className="single-select-trigger" aria-label={label}>
      <Select.Value placeholder={placeholder} />
      <Select.Icon><ChevronDownIcon size={16} aria-hidden="true" /></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Positioner className="single-select-positioner" data-picker-popover="" align="start" sideOffset={6} collisionPadding={12} alignItemWithTrigger={false}>
        <Select.Popup className="single-select-popup">
          <Select.List>
            {items.map(item => <Select.Item key={item.value} value={item.value} className="single-select-option">
              <Select.ItemText>{item.label}</Select.ItemText>
              <Select.ItemIndicator><CheckIcon size={16} aria-hidden="true" /></Select.ItemIndicator>
            </Select.Item>)}
          </Select.List>
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  </Select.Root>;
}
