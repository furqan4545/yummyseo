import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "cn";

export function Spinner({
  size = "sm",
  label,
}: {
  size?: "sm" | "xs";
  label?: string;
}) {
  return (
    <span
      className={cn("o-spin", size === "xs" && "o-xs")}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}

export function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (
    checked: boolean,
    event: React.MouseEvent<HTMLInputElement>,
  ) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className="o-cbx" onClick={(event) => event.stopPropagation()}>
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        checked={checked}
        // Click, not change: the click carries shiftKey for range selection.
        onChange={() => {}}
        onClick={(event) => onChange(event.currentTarget.checked, event)}
      />
      <span />
    </label>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id,
  ...aria
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <SwitchPrimitive.Root
      id={id}
      className="o-switch"
      checked={checked}
      disabled={disabled}
      onCheckedChange={onCheckedChange}
      {...aria}
    >
      <SwitchPrimitive.Thumb className="o-switch-thumb" />
    </SwitchPrimitive.Root>
  );
}

/**
 * Puts a glass lozenge under the container's `[data-lz-on]` child: it slides
 * there after a pointer switch and moves at once after a keyboard one.
 */
export function useLozenge(
  container: RefObject<HTMLElement | null>,
  lozenge: RefObject<HTMLElement | null>,
  activeKey: unknown,
) {
  const last = useRef<{ l: number; t: number; w: number; h: number } | null>(
    null,
  );
  useLayoutEffect(() => {
    const box = container.current;
    const lz = lozenge.current;
    if (!box || !lz) return;
    const place = (animate: boolean) => {
      const on = box.querySelector<HTMLElement>("[data-lz-on]");
      if (!on || !on.offsetWidth) {
        lz.style.opacity = "0";
        last.current = null;
        return;
      }
      lz.style.opacity = "1";
      const to = {
        l: on.offsetLeft,
        t: on.offsetTop,
        w: on.offsetWidth,
        h: on.offsetHeight,
      };
      const from = last.current;
      last.current = to;
      Object.assign(lz.style, {
        left: `${to.l}px`,
        top: `${to.t}px`,
        width: `${to.w}px`,
        height: `${to.h}px`,
      });
      if (!animate) return;
      for (const running of lz.getAnimations()) running.cancel();
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      // A keyboard switch leaves focus visible on an item. Arrow keys repeat
      // fast, so the lozenge keeps up with no animation.
      const keyed = box.querySelector(":focus-visible") !== null;
      if (reduce || keyed || !from || !from.w) return;
      if (from.l === to.l && from.w === to.w && from.t === to.t) return;
      lz.animate(
        [
          {
            transform: `translate(${from.l - to.l}px, ${from.t - to.t}px) scaleX(${from.w / to.w})`,
          },
          { transform: "none" },
        ],
        { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
      );
    };
    place(true);
    const resize = new ResizeObserver(() => place(false));
    // The container and every item: an item can change width on its own,
    // for example when a tab's status dot comes and goes.
    resize.observe(box);
    for (const child of box.children) resize.observe(child);
    void document.fonts?.ready.then(() => place(false));
    return () => resize.disconnect();
  }, [activeKey, container, lozenge]);
}

export function Seg<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = "md",
  block = false,
  panelId,
}: {
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "md";
  block?: boolean;
  /**
   * Set when the control swaps the panel with this id: it is then a tab list
   * (each tab's id is `${panelId}-${value}`), not a radio group.
   */
  panelId?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const lz = useRef<HTMLSpanElement>(null);
  useLozenge(box, lz, value);
  const enabled = options.filter((option) => !option.disabled);
  return (
    <div
      ref={box}
      role={panelId ? "tablist" : "radiogroup"}
      aria-label={label}
      className={cn("o-seg", size === "sm" && "o-sm", block && "o-block")}
      onKeyDown={(event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const index = enabled.findIndex((option) => option.value === value);
        const next = enabled[(index + step + enabled.length) % enabled.length];
        if (!next) return;
        onChange(next.value);
        box.current
          ?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)
          ?.focus();
      }}
    >
      <span ref={lz} className="o-lz o-thick o-cast" aria-hidden />
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            {...(panelId
              ? {
                  role: "tab",
                  id: `${panelId}-${option.value}`,
                  "aria-selected": on,
                  "aria-controls": panelId,
                }
              : { role: "radio", "aria-checked": on })}
            tabIndex={on ? 0 : -1}
            data-value={option.value}
            data-lz-on={on ? "" : undefined}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
