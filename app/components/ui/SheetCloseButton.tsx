"use client";

import { type ButtonHTMLAttributes } from "react";
import { LiquidButton } from "./LiquidGlass";
import { useMobileGlass } from "./useMobileGlass";
import { XIcon } from "./icons";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "type">;

/** Only the sheet's dismiss control takes glass; its contents stay matte. */
export function SheetCloseButton({ className = "", "aria-label": label = "Close", ...props }: Props) {
  const material = useMobileGlass();
  const Control = material === "solid" ? "button" : LiquidButton;
  return (
    <Control {...props} type="button" aria-label={label}
      className={`sheet-close-button finance-sheet-close finance-mobile-glass ${className}`.trim()}
      data-theme={material === "solid" ? undefined : material}
      data-finance-glass={material === "solid" ? "solid" : "glisse"}>
      <XIcon aria-hidden="true" size={20} />
    </Control>
  );
}
