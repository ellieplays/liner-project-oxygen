import { useEffect, useRef, useState } from "react";
import {
  ACCENT_COLORS,
  accentTones,
  type AccentColor,
} from "../../store/accentStore";
import { useIsDarkTheme } from "../../store/customizationStore";

const SIZE = 22;
const GAP = 10;
const RING_PAD = 4;
const RING_WIDTH = 2;
const SLIDE_MS = 200;
const HEIGHT = SIZE + RING_PAD * 2;
// one extra slot for the custom color picker
const WIDTH = (ACCENT_COLORS.length + 1) * (SIZE + GAP) - GAP + RING_PAD * 2;

const centerOf = (index: number) => RING_PAD + SIZE / 2 + index * (SIZE + GAP);

export function AccentPicker({
  value,
  onChange,
  label,
}: {
  value: AccentColor;
  onChange: (color: AccentColor) => void;
  label: string;
}) {
  const dark = useIsDarkTheme();
  const [shown, setShown] = useState(value);
  const [canTransition, setCanTransition] = useState(false);
  const pending = useRef<{ timer: number; commit: () => void } | null>(null);
  const isPreset = (ACCENT_COLORS as readonly string[]).includes(shown);
  const index = Math.max(
    0,
    ACCENT_COLORS.indexOf(shown as (typeof ACCENT_COLORS)[number]),
  );

  useEffect(() => setShown(value), [value]);
  useEffect(() => {
    const id = requestAnimationFrame(() => setCanTransition(true));
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(
    () => () => {
      if (!pending.current) return;
      window.clearTimeout(pending.current.timer);
      pending.current.commit();
    },
    [],
  );

  const pick = (color: AccentColor) => {
    setCanTransition(true);
    setShown(color);
    if (pending.current) window.clearTimeout(pending.current.timer);
    const commit = () => {
      pending.current = null;
      onChange(color);
    };
    pending.current = { timer: window.setTimeout(commit, SLIDE_MS), commit };
  };

  const pickCustom = (color: string) => {
    setCanTransition(true);
    if (pending.current) {
      window.clearTimeout(pending.current.timer);
      pending.current.commit();
    }
    setShown(color);
    onChange(color);
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="relative flex items-center"
      style={{ gap: GAP }}
    >
      <svg
        aria-hidden
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="pointer-events-none absolute block max-w-none"
        style={{ left: -RING_PAD, top: -RING_PAD }}
      >
        {ACCENT_COLORS.map((color, i) => (
          <circle
            key={color}
            cx={centerOf(i)}
            cy={HEIGHT / 2}
            r={SIZE / 2}
            fill={accentTones(color, dark).fill}
          />
        ))}
        {isPreset ? (
          <circle
            className={
              canTransition
                ? "transition-[cx,stroke] duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
                : undefined
            }
            cx={centerOf(index)}
            cy={HEIGHT / 2}
            r={HEIGHT / 2 - RING_WIDTH / 2}
            fill="none"
            strokeWidth={RING_WIDTH}
            style={{
              cx: centerOf(index),
              stroke: accentTones(shown, dark).fill,
            }}
          />
        ) : null}
      </svg>
      {ACCENT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={color === shown}
          aria-label={color}
          onClick={() => pick(color)}
          className="relative shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-text-primary/40"
          style={{ width: SIZE, height: SIZE }}
        />
      ))}
      <label
        aria-label={label}
        title={isPreset ? label : shown}
        className="relative block shrink-0 cursor-pointer overflow-hidden rounded-full"
        style={{
          width: SIZE,
          height: SIZE,
          backgroundColor: isPreset ? undefined : shown,
          backgroundImage: isPreset
            ? "conic-gradient(#ff4545, #ffa53d, #dcf4ca, #38bdf8, #8d76ff, #ff4545)"
            : undefined,
          outline: isPreset ? undefined : "2px solid var(--text-primary)",
          outlineOffset: 2,
        }}
      >
        <input
          type="color"
          aria-hidden
          tabIndex={-1}
          value={isPreset ? "#DCF4CA" : shown}
          onChange={(event) => pickCustom(event.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}
