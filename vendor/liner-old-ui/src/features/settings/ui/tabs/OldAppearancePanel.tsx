import { useRef, useState } from "react";
import { MenuSelect, Slider, ToggleSwitch } from "@/shared/ui";
import { SegmentedControl, SettingRow, SettingSection } from "../controls";
import {
  OLD_COLOR_FIELDS,
  OLD_PRESETS,
  useOldAppearanceStore,
  type MotionMode,
  type OldColorKey,
} from "../../store/oldAppearanceStore";
import { exitOldUi, isOxygenEmbedded } from "@/shared/api/oxygenHost";

const FONT_OPTIONS = [
  { value: "inter", label: "Inter" },
  { value: "montserrat", label: "Montserrat" },
  { value: "roboto", label: "Roboto Flex" },
  { value: "playfair", label: "Playfair" },
  { value: "mono", label: "Geist Mono" },
  { value: "sf", label: "SF Pro" },
  { value: "custom", label: "Custom font…" },
] as const;

function ColorSwatch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-[8px] text-[13px] text-text-secondary">
      <input
        type="color"
        value={value || "#000000"}
        onChange={(e) => onChange(e.target.value)}
        className="h-[26px] w-[38px] cursor-pointer rounded-[6px] border-0 bg-transparent p-0"
        aria-label={label}
      />
      <span>{label}</span>
      {value ? (
        <span className="font-mono text-[11px] text-text-tertiary">{value}</span>
      ) : (
        <span className="text-[11px] text-text-tertiary">theme</span>
      )}
    </label>
  );
}

/**
 * Full customization for the embedded old UI: colors, font, radius,
 * blur, zoom, motion, sidebar/player placement, lyrics, background
 * image + blur, and custom CSS. Applied live by useOldAppearanceSync
 * and persisted in this build's localStorage.
 */
export function OldAppearancePanel({ searchQuery }: { searchQuery?: string }) {
  // Shallow field selectors only: subscribing to the whole store object
  // re-renders (and can loop) whenever any field identity changes.
  const fontId = useOldAppearanceStore((st) => st.fontId);
  const customFont = useOldAppearanceStore((st) => st.customFont);
  const uiScale = useOldAppearanceStore((st) => st.uiScale);
  const radiusScale = useOldAppearanceStore((st) => st.radiusScale);
  const glassBlur = useOldAppearanceStore((st) => st.glassBlur);
  const motion = useOldAppearanceStore((st) => st.motion);
  const introEnabled = useOldAppearanceStore((st) => st.introEnabled);
  const sidebarWidth = useOldAppearanceStore((st) => st.sidebarWidth);
  const sidebarPosition = useOldAppearanceStore((st) => st.sidebarPosition);
  const playerBarPosition = useOldAppearanceStore((st) => st.playerBarPosition);
  const playerBarStyle = useOldAppearanceStore((st) => st.playerBarStyle);
  const windowControlsSide = useOldAppearanceStore((st) => st.windowControlsSide);
  const lyricsFontScale = useOldAppearanceStore((st) => st.lyricsFontScale);
  const lyricsInactiveOpacity = useOldAppearanceStore(
    (st) => st.lyricsInactiveOpacity,
  );
  const lyricsInactiveBlur = useOldAppearanceStore((st) => st.lyricsInactiveBlur);
  const lyricsGlow = useOldAppearanceStore((st) => st.lyricsGlow);
  const customBackground = useOldAppearanceStore((st) => st.customBackground);
  const customBackgroundBlur = useOldAppearanceStore(
    (st) => st.customBackgroundBlur,
  );
  const colors = useOldAppearanceStore((st) => st.colors);
  const s = {
    fontId,
    customFont,
    uiScale,
    radiusScale,
    glassBlur,
    motion,
    introEnabled,
    sidebarWidth,
    sidebarPosition,
    playerBarPosition,
    playerBarStyle,
    windowControlsSide,
    lyricsFontScale,
    lyricsInactiveOpacity,
    lyricsInactiveBlur,
    lyricsGlow,
    customBackground,
    customBackgroundBlur,
    colors,
  };
  const setColor = useOldAppearanceStore((st) => st.setColor);
  const applyPatch = useOldAppearanceStore((st) => st.applyPatch);
  const resetAll = useOldAppearanceStore((st) => st.resetAll);
  const fileRef = useRef<HTMLInputElement>(null);
  const [tooLarge, setTooLarge] = useState(false);

  const handleFile = (file: File | undefined) => {
    setTooLarge(false);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      if (dataUrl.length > 2_500_000) {
        setTooLarge(true);
        return;
      }
      applyPatch({ customBackground: dataUrl });
    };
    reader.onerror = () => setTooLarge(true);
    reader.readAsDataURL(file);
  };

  return (
    <>
      <SettingSection label="Old UI preset themes">
        <div className="flex flex-wrap gap-[8px] px-[16px] py-[10px]">
          {OLD_PRESETS.map((preset) => {
            const surface =
              preset.values.colors?.bgSurface ||
              (preset.id === "paper" ? "#efe4cd" : "#0a0a0a");
            const panel =
              preset.values.colors?.bgPanel ||
              (preset.id === "paper" ? "#d9c8a8" : "#1a1a1a");
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPatch(preset.values)}
                className="flex w-[104px] cursor-pointer flex-col gap-[6px] rounded-[10px] border-0 bg-transparent p-0 text-left"
              >
                <span
                  className="flex h-[42px] w-full items-end gap-[4px] overflow-hidden rounded-[8px] p-[6px]"
                  style={{
                    background: `linear-gradient(135deg, ${surface}, ${panel})`,
                  }}
                >
                  <span className="h-[14px] flex-1 rounded-[3px] bg-white/25" />
                  <span className="h-[22px] flex-1 rounded-[3px] bg-white/15" />
                  <span className="h-[10px] flex-1 rounded-[3px] bg-white/35" />
                </span>
                <span className="text-[12px] font-[500] text-text-primary">
                  {preset.name}
                </span>
              </button>
            );
          })}
        </div>
      </SettingSection>

      <SettingSection label="Old UI customization">
        {isOxygenEmbedded() ? (
          <SettingRow
            title="Old UI (v0.2.11)"
            description="This build is the old v0.2.11 interface. Turn this off to return to the current interface."
            searchQuery={searchQuery}
            control={
              <ToggleSwitch
                checked
                onChange={(checked) => {
                  if (!checked) exitOldUi();
                }}
                ariaLabel="Old UI (v0.2.11)"
              />
            }
          />
        ) : null}

        <SettingRow
          title="Interface font"
          description="Font for the whole old interface."
          searchQuery={searchQuery}
          control={
            <MenuSelect
              options={FONT_OPTIONS}
              value={s.fontId}
              onChange={(v) => applyPatch({ fontId: v })}
              className="min-w-[150px]"
              aria-label="Interface font"
            />
          }
        />
        {s.fontId === "custom" ? (
          <SettingRow
            title="Custom font name"
            description="Exact family name as installed, for example Segoe UI."
            searchQuery={searchQuery}
            control={
              <input
                value={s.customFont}
                onChange={(e) => applyPatch({ customFont: e.target.value })}
                placeholder="Font family name"
                className="w-[190px] rounded-[8px] bg-black/[0.05] px-[10px] py-[7px] text-[13px] text-text-primary outline-none dark:bg-white/[0.07]"
                aria-label="Custom font name"
              />
            }
          />
        ) : null}

        <SettingRow
          title="Interface scale"
          description="Scales the whole old interface up or down."
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={Math.round(s.uiScale * 100)}
                min={80}
                max={130}
                step={5}
                formatValue={(v) => `${v}%`}
                onChange={(v) => applyPatch({ uiScale: v / 100 })}
                ariaLabel="Interface scale"
              />
            </div>
          }
        />
        <SettingRow
          title="Corner radius"
          description="Sharp at 0%, extra round at 200%."
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={Math.round(s.radiusScale * 100)}
                min={0}
                max={200}
                step={10}
                formatValue={(v) => `${v}%`}
                onChange={(v) => applyPatch({ radiusScale: v / 100 })}
                ariaLabel="Corner radius"
              />
            </div>
          }
        />
        <SettingRow
          title="Glass blur"
          description="Backdrop blur strength on glass surfaces."
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={s.glassBlur}
                min={0}
                max={40}
                step={2}
                unit="px"
                onChange={(v) => applyPatch({ glassBlur: v })}
                ariaLabel="Glass blur"
              />
            </div>
          }
        />
        <SettingRow
          title="Gaming mode"
          description="For when a game needs every frame: animations, glass blur and glow effects off, intro skipped."
          searchQuery={searchQuery}
          control={
            <ToggleSwitch
              checked={s.gamingMode}
              onChange={(v) => applyPatch({ gamingMode: v })}
              ariaLabel="Gaming mode"
            />
          }
        />
        <SettingRow
          title="Motion"
          description="Reduced removes animations and transitions."
          searchQuery={searchQuery}
          control={
            <SegmentedControl<MotionMode>
              options={[
                { value: "full", label: "Full" },
                { value: "reduced", label: "Reduced" },
              ]}
              value={s.motion}
              onChange={(v) => applyPatch({ motion: v })}
              ariaLabel="Motion"
            />
          }
        />
        <SettingRow
          title="Intro animation"
          description="Play the logo animation when the app starts."
          searchQuery={searchQuery}
          control={
            <ToggleSwitch
              checked={s.introEnabled}
              onChange={(v) => applyPatch({ introEnabled: v })}
              ariaLabel="Intro animation"
            />
          }
        />
      </SettingSection>

      <SettingSection label="Old UI colors">
        <div className="grid grid-cols-2 gap-[10px] px-[16px] py-[10px]">
          {OLD_COLOR_FIELDS.map((field) => (
            <ColorSwatch
              key={field.key}
              label={field.label}
              value={s.colors[field.key]}
              onChange={(v: string) => setColor(field.key as OldColorKey, v)}
            />
          ))}
        </div>
        <SettingRow
          title="Reset colors"
          description="Clears every custom color back to the theme defaults."
          searchQuery={searchQuery}
          control={
            <button
              type="button"
              onClick={() =>
                applyPatch({
                  colors: {
                    bgCanvas: "",
                    bgSurface: "",
                    bgPrimary: "",
                    bgElevated: "",
                    bgPanel: "",
                    textPrimary: "",
                    textSecondary: "",
                    textTertiary: "",
                  },
                })
              }
              className="cursor-pointer rounded-[8px] border-0 bg-black/[0.05] px-[10px] py-[5px] text-[12px] font-[600] text-text-secondary hover:bg-black/[0.09] dark:bg-white/[0.07]"
            >
              Clear colors
            </button>
          }
        />
      </SettingSection>

      <SettingSection label="Old UI frame">
        <SettingRow
          title="Sidebar width"
          description="56px is the icon rail. Wider sidebars show text labels."
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={s.sidebarWidth}
                min={56}
                max={260}
                step={4}
                unit="px"
                onChange={(v) => applyPatch({ sidebarWidth: v })}
                ariaLabel="Sidebar width"
              />
            </div>
          }
        />
        <SettingRow
          title="Sidebar position"
          searchQuery={searchQuery}
          control={
            <SegmentedControl<"left" | "right">
              options={[
                { value: "left", label: "Left" },
                { value: "right", label: "Right" },
              ]}
              value={s.sidebarPosition}
              onChange={(v) => applyPatch({ sidebarPosition: v })}
              ariaLabel="Sidebar position"
            />
          }
        />
        <SettingRow
          title="Player bar position"
          searchQuery={searchQuery}
          control={
            <SegmentedControl<"bottom" | "top">
              options={[
                { value: "bottom", label: "Bottom" },
                { value: "top", label: "Top" },
              ]}
              value={s.playerBarPosition}
              onChange={(v) => applyPatch({ playerBarPosition: v })}
              ariaLabel="Player bar position"
            />
          }
        />
        <SettingRow
          title="Player bar style"
          searchQuery={searchQuery}
          control={
            <SegmentedControl<"classic" | "floating">
              options={[
                { value: "classic", label: "Classic" },
                { value: "floating", label: "Floating" },
              ]}
              value={s.playerBarStyle}
              onChange={(v) => applyPatch({ playerBarStyle: v })}
              ariaLabel="Player bar style"
            />
          }
        />
        <SettingRow
          title="Window controls side"
          searchQuery={searchQuery}
          control={
            <SegmentedControl<"right" | "left">
              options={[
                { value: "right", label: "Right" },
                { value: "left", label: "Left" },
              ]}
              value={s.windowControlsSide}
              onChange={(v) => applyPatch({ windowControlsSide: v })}
              ariaLabel="Window controls side"
            />
          }
        />
      </SettingSection>

      <SettingSection label="Old UI lyrics">
        <SettingRow
          title="Lyrics size"
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={Math.round(s.lyricsFontScale * 100)}
                min={80}
                max={160}
                step={5}
                formatValue={(v) => `${v}%`}
                onChange={(v) => applyPatch({ lyricsFontScale: v / 100 })}
                ariaLabel="Lyrics size"
              />
            </div>
          }
        />
        <SettingRow
          title="Inactive lines opacity"
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={Math.round(s.lyricsInactiveOpacity * 100)}
                min={5}
                max={90}
                step={5}
                formatValue={(v) => `${v}%`}
                onChange={(v) => applyPatch({ lyricsInactiveOpacity: v / 100 })}
                ariaLabel="Inactive lines opacity"
              />
            </div>
          }
        />
        <SettingRow
          title="Inactive lines blur"
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={Math.round(s.lyricsInactiveBlur * 10)}
                min={0}
                max={40}
                step={1}
                formatValue={(v) => `${(v / 10).toFixed(1)}px`}
                onChange={(v) => applyPatch({ lyricsInactiveBlur: v / 10 })}
                ariaLabel="Inactive lines blur"
              />
            </div>
          }
        />
        <SettingRow
          title="Long-word glow"
          searchQuery={searchQuery}
          control={
            <div className="w-[190px]">
              <Slider
                value={Math.round(s.lyricsGlow * 100)}
                min={0}
                max={200}
                step={10}
                formatValue={(v) => `${v}%`}
                onChange={(v) => applyPatch({ lyricsGlow: v / 100 })}
                ariaLabel="Long-word glow"
              />
            </div>
          }
        />
      </SettingSection>

      <SettingSection label="Old UI background">
        <SettingRow
          title="Custom background"
          description="A PNG (or JPEG/WebP) shown full-window behind the old interface."
          searchQuery={searchQuery}
          control={
            <div className="flex items-center gap-[8px]">
              {s.customBackground ? (
                <img
                  src={s.customBackground}
                  alt=""
                  className="h-[34px] w-[56px] shrink-0 rounded-[8px] object-cover"
                  style={
                    s.customBackgroundBlur > 0
                      ? { filter: `blur(${s.customBackgroundBlur}px)` }
                      : undefined
                  }
                />
              ) : null}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                className="hidden"
                aria-label="Choose image"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="cursor-pointer rounded-[8px] border-0 bg-black/[0.05] px-[10px] py-[5px] text-[12px] font-[600] text-text-secondary hover:bg-black/[0.09] dark:bg-white/[0.07]"
              >
                Choose image…
              </button>
              {s.customBackground ? (
                <button
                  type="button"
                  onClick={() => applyPatch({ customBackground: "" })}
                  className="cursor-pointer rounded-[8px] border-0 bg-black/[0.05] px-[10px] py-[5px] text-[12px] font-[600] text-text-secondary hover:bg-black/[0.09] dark:bg-white/[0.07]"
                >
                  Remove background
                </button>
              ) : null}
            </div>
          }
        />
        {tooLarge ? (
          <p className="px-[16px] pb-[4px] text-[12px] text-red-500">
            That image is too large to save. Pick a smaller PNG or JPEG.
          </p>
        ) : null}
        {s.customBackground ? (
          <SettingRow
            title="Background blur"
            description="How frosted the background looks. 0px is the sharp image."
            searchQuery={searchQuery}
            control={
              <div className="w-[190px]">
                <Slider
                  value={s.customBackgroundBlur}
                  min={0}
                  max={100}
                  step={2}
                  unit="px"
                  onChange={(v) => applyPatch({ customBackgroundBlur: v })}
                  ariaLabel="Background blur"
                />
              </div>
            }
          />
        ) : null}
        <SettingRow
          title="Reset old UI customization"
          description="Restores every old UI customization value to its defaults."
          searchQuery={searchQuery}
          control={
            <button
              type="button"
              onClick={resetAll}
              className="cursor-pointer rounded-[8px] border-0 bg-black/[0.05] px-[10px] py-[5px] text-[12px] font-[600] text-text-secondary hover:bg-black/[0.09] dark:bg-white/[0.07]"
            >
              Reset all
            </button>
          }
        />
      </SettingSection>

      <SettingSection label="Old UI custom CSS">
        <div className="px-[16px] py-[10px]">
          <textarea
            value={s.customCss}
            placeholder=".song-row:hover { background: rgba(255,255,255,0.1); }"
            spellCheck={false}
            aria-label="Custom CSS"
            onChange={(e) => applyPatch({ customCss: e.target.value })}
            className="min-h-[120px] w-full resize-y rounded-[8px] bg-black/[0.05] px-[12px] py-[10px] font-mono text-[12px] leading-[17px] text-text-primary outline-none placeholder:text-text-tertiary focus:bg-black/[0.08] dark:bg-white/[0.07]"
          />
          {s.customCss ? (
            <div className="flex justify-end pt-[8px]">
              <button
                type="button"
                onClick={() => applyPatch({ customCss: "" })}
                className="cursor-pointer rounded-[8px] border-0 bg-black/[0.05] px-[10px] py-[5px] text-[12px] font-[600] text-text-secondary hover:bg-black/[0.09] dark:bg-white/[0.07]"
              >
                Clear CSS
              </button>
            </div>
          ) : null}
        </div>
      </SettingSection>
    </>
  );
}
