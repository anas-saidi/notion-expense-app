"use client";

import "./sheet-layout.css";
import { lockModalBackground } from "./modal-background";

import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion, useDragControls, useIsPresent, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { createPortal } from "react-dom";

// Match the app shell: mobile navigation and sheets switch to the desktop
// rail and centered dialogs together.
const DESKTOP_BREAKPOINT = 900;
// Wide enough for sidebar + content + a docked inspector (see globals.css).
const INSPECTOR_BREAKPOINT = 1200;
const MOBILE_SHEET_TOP = "calc(var(--safe-top) + 76px)";
let openSheetCount = 0;
const openPanels: HTMLElement[] = [];

/** The exit may remain visible, but stops intercepting the next task immediately. */
function SheetPresenceLayer({ style, ...props }: HTMLMotionProps<"div">) {
  const present = useIsPresent();
  return <motion.div {...props} aria-hidden={present ? undefined : true}
    style={present ? style : { ...style, pointerEvents: "none" }} />;
}

type BottomSheetProps = {
  open: boolean;
  /** Own the whole viewport, including the mobile header, while this modal is open. */
  lockBackground?: boolean;
  restoreFocusTo?: () => HTMLElement | null;
  /** Keep an opt-in mobile composer above the software keyboard. */
  fitKeyboard?: boolean;
  onClose: () => void;
  children: ReactNode;
  label?: string;
  labelledBy?: string;
  panelRef?: RefObject<HTMLDivElement>;
  size?: "compact" | "standard" | "account" | "planning";
  /** Content-sized by default; editors and long lists can request a bounded workspace. */
  desktopHeight?: "content" | "fill";
  maxHeight?: string;
  zIndex?: number;
  showHandle?: boolean;
  panelStyle?: CSSProperties;
  contentStyle?: CSSProperties;
  backdropStrength?: number;
  /** Keep a global header interactive by starting the backdrop below it. */
  backdropTop?: string;
  /** Height ratios (0–1). E.g. [0, 0.62, 1] — initialSnap index sets opening height. */
  snapPoints?: number[];
  /** Index into snapPoints that sets the opening height. */
  initialSnap?: number;
  /** "default" = established full sheet; "content" hugs short tasks and clamps tall ones. */
  detent?: "default" | "content";
  /** "bottom" = slides up from bottom edge; "center" = centered wider layout. */
  align?: "bottom" | "center";
  /** Desktop only: fill the full viewport (width 100vw, height 100dvh, no border-radius). */
  desktopFullscreen?: boolean;
  /** Center a wide workspace within the viewport instead of the app content rail. */
  desktopViewportCentered?: boolean;
  /** Mobile modal presented above another sheet; preserves a small visible edge of the parent layer. */
  layered?: boolean;
  /** Let task-focused mobile sheets use the full viewport width. */
  mobileFullWidth?: boolean;
  /** Override the mobile top inset for tall task sheets. */
  mobileTop?: string;
  /** Enable mobile swipe-to-dismiss from the sheet or only its handle. */
  draggable?: boolean | "handle";
  /** Wide desktop only: dock as a non-modal right-side panel; the page stays interactive. */
  desktopInspector?: boolean;
};

export function BottomSheet({
  open,
  lockBackground = false,
  restoreFocusTo,
  fitKeyboard = false,
  onClose,
  children,
  label,
  labelledBy,
  panelRef,
  size = "standard",
  desktopHeight = "content",
  maxHeight,
  zIndex = 70,
  showHandle = true,
  panelStyle,
  contentStyle,
  backdropStrength = 0.16,
  backdropTop,
  align = "bottom",
  desktopFullscreen = false,
  desktopViewportCentered = false,
  detent = "default",
  layered = false,
  mobileFullWidth = true,
  mobileTop,
  draggable = true,
  desktopInspector = false,
}: BottomSheetProps) {
  const maxWidth = `var(--dialog-width-${size})`;
  const [mounted, setMounted] = useState(false);
  const localPanelRef = useRef<HTMLDivElement>(null);
  const restoreFocusToRef = useRef(restoreFocusTo);
  restoreFocusToRef.current = restoreFocusTo;
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const reduceMotion = useReducedMotion();
  const dragControls = useDragControls();
  const dragFromHandle = draggable === "handle";
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    openSheetCount += 1;
    document.documentElement.classList.add("has-open-sheet");
    return () => {
      openSheetCount = Math.max(0, openSheetCount - 1);
      if (openSheetCount === 0) document.documentElement.classList.remove("has-open-sheet");
    };
  }, [open]);

  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= DESKTOP_BREAKPOINT,
  );
  const [isWide, setIsWide] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= INSPECTOR_BREAKPOINT,
  );
  useEffect(() => {
    const check = () => {
      setIsDesktop(window.innerWidth >= DESKTOP_BREAKPOINT);
      setIsWide(window.innerWidth >= INSPECTOR_BREAKPOINT);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  const isInspector = desktopInspector && isWide;
  const [keyboardBounds, setKeyboardBounds] = useState<{ top: number; bottom: number; height: number }>();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !fitKeyboard || isDesktop || !viewport) {
      setKeyboardBounds(undefined);
      return;
    }
    const sync = () => {
      // Safari pans the visual viewport when focusing a field. Both its
      // offset and its size matter; browser chrome and pinch zoom do not.
      const layoutHeight = window.innerHeight;
      const height = viewport.height;
      const top = Math.max(0, viewport.offsetTop);
      const bottom = Math.max(0, layoutHeight - height - top);
      const keyboard = Math.abs(viewport.scale - 1) < 0.01 && layoutHeight - height >= 140;
      setKeyboardBounds(previous => !keyboard ? undefined
        : previous?.top === top && previous.bottom === bottom && previous.height === height
        ? previous : { top, bottom, height });
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [open, fitKeyboard, isDesktop]);
  const fittedKeyboard = !isDesktop && fitKeyboard ? keyboardBounds : undefined;

  // Lets the app content shrink so the docked panel never covers it.
  useEffect(() => {
    if (!open || !isInspector) return;
    document.documentElement.classList.add("has-inspector");
    return () => document.documentElement.classList.remove("has-inspector");
  }, [open, isInspector]);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef?.current ?? localPanelRef.current;
    const active = document.activeElement;
    // The first pass can precede portal mounting. Keep its opener rather than
    // replacing it with a descendant or body during the mounted-state pass.
    if (active instanceof HTMLElement && active !== document.body && !panel?.contains(active)) {
      returnFocusRef.current = active;
    }
    if (!panel) return;

    // A stacked task must not expose controls from the previous sheet.
    // Inert is reference counted so closing the child restores its parent.
    const unlockLower = isInspector ? [] : openPanels.filter(other => other.isConnected).map(lockModalBackground);
    openPanels.push(panel);
    const selector = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
    const focusable = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(element => element.tabIndex >= 0 && !element.closest("[inert], [aria-hidden=true]") && element.getClientRects().length > 0);
    const header = !isDesktop && !lockBackground && !layered && !desktopFullscreen
      ? document.querySelector<HTMLElement>(".app-shell-root .app-header") : null;
    // Focus the sheet itself, not its first control: a first control focused on open (a scope chip, say) shows a
    // focus ring nobody asked for. Screen readers still land in the dialog; Tab moves to the first control.
    // A control that already took focus (autoFocus) keeps it.
    if (!panel.hasAttribute("tabindex")) panel.setAttribute("tabindex", "-1");
    const frame = requestAnimationFrame(() => { if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true }); });

    const onKeyDown = (event: KeyboardEvent) => {
      // Anchored pickers are portalled and own their keyboard loop.
      if (event.defaultPrevented || (event.target instanceof Element && event.target.closest("[data-picker-popover]"))) return;
      if (openPanels.at(-1) !== panel) return;
      if (event.key === "Tab" && !isInspector) {
        // Header-preserving phone sheets intentionally let you change scope.
        // Nothing else below the sheet belongs in its keyboard order.
        const items = [...focusable(panel), ...(header ? focusable(header) : [])];
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = index < 0 ? (event.shiftKey ? items.length - 1 : 0)
          : (index + (event.shiftKey ? -1 : 1) + items.length) % items.length;
        event.preventDefault();
        (items[next] ?? panel).focus();
      }
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      unlockLower.forEach(unlock => unlock());
      const index = openPanels.indexOf(panel);
      if (index !== -1) openPanels.splice(index, 1);
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      const opener = returnFocusRef.current;
      requestAnimationFrame(() => {
        const target = restoreFocusToRef.current?.() ?? opener;
        // A sheet can hand off to another sheet during the closing render.
        const currentPanel = openPanels.at(-1);
        const allowedHeader = currentPanel?.dataset.headerInteractive === "true" && target?.closest(".app-header");
        if (target?.isConnected && (!currentPanel || currentPanel.contains(target) || allowedHeader)) target.focus({ preventScroll: true });
      });
    };
  }, [open, panelRef, mounted, isDesktop, isInspector, lockBackground, layered, desktopFullscreen]);

  useEffect(() => {
    if (!open || !mounted || isInspector) return;
    const app = document.querySelector<HTMLElement>(".app-shell-root");
    if (!app) return;
    const content = app.querySelector<HTMLElement>(".app-content");
    const header = content?.querySelector<HTMLElement>(":scope > .app-header");
    if (lockBackground || isDesktop || layered || desktopFullscreen || !content || !header) return lockModalBackground(app);
    // On the intentional header-preserving sheets, make the obscured page
    // and dock inert without stripping the scope and settings actions.
    const releases = new Map<HTMLElement, () => void>();
    const mask = () => {
      for (const node of [...content.children, ...app.children]) {
        if (!(node instanceof HTMLElement) || node === header || node === content || releases.has(node)) continue;
        releases.set(node, lockModalBackground(node));
      }
    };
    mask();
    const observer = new MutationObserver(mask);
    observer.observe(content, { childList: true });
    observer.observe(app, { childList: true });
    return () => { observer.disconnect(); releases.forEach(release => release()); };
  }, [open, mounted, lockBackground, isDesktop, isInspector, layered, desktopFullscreen]);

  if (!mounted) return null;

  const usesContentDetent = detent === "content" && layered;
  const preservesGlobalHeader = !lockBackground && !isDesktop && !layered && !desktopFullscreen && !!document.querySelector(".app-header");
  const resolvedBackdropTop = lockBackground ? "0px" : backdropTop ?? (preservesGlobalHeader ? MOBILE_SHEET_TOP : "0px");
  // Main mobile sheets sit below an interactive header. Keep their rounded
  // corners on the page canvas instead of exposing a gray rectangle behind them.
  const backdropOpacity = preservesGlobalHeader
    ? 0
    : isDesktop ? Math.max(backdropStrength, 0.25) : backdropStrength;

  const sheet = (
    <>
      {/* Backdrop — none for the docked inspector, so the page stays clickable */}
      {!isInspector && <SheetPresenceLayer
        key="sheet-backdrop"
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: backdropOpacity }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.22 }}
        onClick={onClose}
        style={{
          position: "fixed",
          top: resolvedBackdropTop,
          right: 0,
          bottom: 0,
          left: 0,
          background: "var(--sheet-scrim)",
          zIndex: zIndex - 1,
        }}
      />}

      {/*
       * Outer motion.div — owns position:fixed + the slide animation.
       * Kept separate from panelStyle so the consumer's `position:"relative"`
       * (or any other positional style) never clobbers our fixed layout.
       *
       * Desktop (≥ 900px): centered modal with fade+scale animation, no drag.
       * Mobile (< 900px): bottom sheet with slide-up animation and drag-to-close.
       */}
      <SheetPresenceLayer
        key="sheet-panel"
        className="bottom-sheet-frame"
        data-keyboard-fitted={fittedKeyboard ? "true" : undefined}
        initial={reduceMotion ? false : isInspector ? { x: "100%" } : isDesktop ? { scale: 0.97 } : { y: "100%" }}
        animate={isInspector ? { x: 0 } : isDesktop ? { opacity: 1, scale: 1 } : { y: 0 }}
        exit={isInspector ? { x: "100%" } : isDesktop ? { opacity: 0, scale: 0.97 } : { y: "100%" }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : isDesktop
            ? { type: "spring", stiffness: 400, damping: 32 }
            : { type: "spring", stiffness: 380, damping: 38 }
        }
        {...(!isDesktop && (dragFromHandle ? showHandle : draggable) && {
          drag: "y" as const,
          dragListener: !dragFromHandle,
          dragControls,
          dragConstraints: { top: 0 },
          dragElastic: { top: 0.05, bottom: 0.4 },
          dragMomentum: false,
          onDragEnd: (_: unknown, info: { offset: { y: number }; velocity: { y: number } }) => {
            if (info.offset.y > 80 || info.velocity.y > 450) {
              onClose();
            }
          },
        })}
        style={
          isInspector
            ? {
                position: "fixed",
                top: 0,
                right: 0,
                bottom: 0,
                width: "var(--inspector-width)",
                background: "var(--surface)",
                borderLeft: "1px solid color-mix(in srgb, var(--border2) 56%, transparent)",
                zIndex,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }
            : isDesktop
            ? desktopFullscreen
              ? {
                  position: "fixed",
                  inset: 0,
                  width: "100vw",
                  height: "100dvh",
                  background: "var(--surface)",
                  borderRadius: 0,
                  zIndex,
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                }
              : {
                  position: "fixed",
                  top: "50%",
                  left: desktopViewportCentered ? "50%" : "var(--sheet-center-x, 50%)",
                  x: "-50%",
                  y: "-50%",
                  width: `min(${maxWidth}, calc(100vw - 48px))`,
                  height: desktopHeight === "fill"
                    ? `min(760px, ${maxHeight ?? "calc(100dvh - 48px)"})`
                    : "auto",
                  maxHeight: `min(${maxHeight ?? "calc(100dvh - 48px)"}, calc(100dvh - 48px))`,
                  borderRadius: "var(--radius-sheet)",
                  background: "var(--surface)",
                  zIndex,
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                }
            : {
                position: "fixed",
                top: fittedKeyboard?.top ?? (usesContentDetent ? "auto" : layered ? "calc(var(--safe-top) + 88px)" : MOBILE_SHEET_TOP),
                bottom: fittedKeyboard?.bottom ?? 0,
                left: "50%",
                x: "-50%",
                width: mobileFullWidth ? "100vw" : `min(${maxWidth}, 90vw)`,
                height: "auto",
                maxHeight: fittedKeyboard?.height ?? maxHeight ?? (mobileTop ? `calc(100dvh - ${mobileTop})` : `calc(100dvh - ${MOBILE_SHEET_TOP})`),
                background: "var(--surface)",
                borderRadius: "var(--radius-sheet) var(--radius-sheet) 0 0",
                boxShadow: "var(--elevation-sheet)",
                overflow: "hidden",
                zIndex,
                display: "flex",
                flexDirection: "column",
              }
        }
      >
        {/*
         * Inner div — receives panelStyle from the consumer.
         * position:"relative" from sheetStyle is safe here (parent is fixed).
         */}
        <div
          ref={panelRef ?? localPanelRef}
          className="bottom-sheet-panel"
          data-size={size}
          data-presentation={isInspector ? "inspector" : isDesktop ? "dialog" : "sheet"}
          data-header-interactive={preservesGlobalHeader ? "true" : undefined}
          role={isInspector ? "complementary" : isDesktop || lockBackground ? "dialog" : "region"}
          aria-modal={(isDesktop || lockBackground) && !isInspector ? "true" : undefined}
          aria-label={label}
          aria-labelledby={labelledBy}
          tabIndex={-1}
          style={{
            flex: (isDesktop && desktopHeight === "content") || usesContentDetent ? "0 1 auto" : 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            boxShadow: isDesktop && !isInspector
              ? "var(--elevation-sheet)"
              : "none",
            ...panelStyle,
            ...(isDesktop ? { background: "var(--surface)", borderRadius: desktopFullscreen || isInspector ? 0 : "var(--radius-sheet)", maxHeight: "100%", minHeight: 0 } : {}),
          }}
        >
          {showHandle && !isDesktop && (
            <div
              onPointerDown={dragFromHandle ? event => dragControls.start(event) : undefined}
              style={{
                display: "flex",
                justifyContent: "center",
                padding: "var(--sheet-grip-top) 0 var(--sheet-grip-bottom)",
                flexShrink: 0,
                cursor: draggable ? "grab" : undefined,
                touchAction: dragFromHandle ? "none" : undefined,
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 999,
                  background: "color-mix(in srgb, var(--text) 23%, transparent)",
                }}
              />
            </div>
          )}

          <div
            className="bottom-sheet-content"
            style={{
              flex: (isDesktop && desktopHeight === "content") || usesContentDetent ? "0 1 auto" : 1,
              minHeight: 0,
              overflow: "auto",
              ...contentStyle,
            }}
          >
            {children}
          </div>
        </div>
      </SheetPresenceLayer>
    </>
  );

  return createPortal(
    <AnimatePresence>{open && sheet}</AnimatePresence>,
    document.body
  );
}
