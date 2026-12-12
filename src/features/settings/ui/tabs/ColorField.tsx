import { useEffect, useState } from "react";
import { TextInput } from "@/shared/ui";
import { normalizeHexColor } from "../../lib/appearance";

/**
 * Swatch + hex text input for one appearance color. An empty value means
 * "theme default"; the swatch then shows the theme's own color.
 */
export function ColorField({
  value,
  fallbackHex,
  label,
  onChange,
}: {
  /** Stored custom hex, or "" for the theme default. */
  value: string;
  fallbackHex: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const shown = value || fallbackHex;
  const [draft, setDraft] = useState(shown);

  useEffect(() => setDraft(shown), [shown]);

  const commitDraft = (next: string) => {
    const normalized = normalizeHexColor(next);
    if (normalized) onChange(normalized);
  };

  return (
    <div className="flex shrink-0 items-center gap-[8px]">
      <label
        aria-label={label}
        title={label}
        className="relative block h-[28px] w-[28px] shrink-0 cursor-pointer overflow-hidden rounded-control border border-alpha-33"
        style={{ backgroundColor: shown }}
      >
        <input
          type="color"
          aria-hidden
          tabIndex={-1}
          value={normalizeHexColor(shown) ?? "#000000"}
          onChange={(event) => onChange(event.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <TextInput
        size="sm"
        aria-label={label}
        value={draft}
        spellCheck={false}
        onChange={(event) => {
          setDraft(event.target.value);
          commitDraft(event.target.value);
        }}
        onBlur={(event) => {
          commitDraft(event.target.value);
          setDraft(normalizeHexColor(event.target.value) ?? shown);
        }}
        className="w-[104px] font-mono"
      />
      {value ? (
        <button
          type="button"
          aria-label={`${label}: reset`}
          title={label}
          onClick={() => onChange("")}
          className="flex h-[28px] w-[28px] shrink-0 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-label text-text-tertiary transition-colors hover:bg-fill-hover hover:text-text-primary"
        >
          {"\u00d7"}
        </button>
      ) : null}
    </div>
  );
}
