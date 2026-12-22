import { useRef, useState } from "react";
import { useTranslation } from "@/languages";
import {
  MenuSelect,
  Slider,
  TextInput,
  ToggleSwitch,
  showToast,
} from "@/shared/ui";
import { cn } from "@/shared/lib/utils";
import {
  SegmentedControl,
  SettingBlock,
  SettingRow,
  SettingSection,
} from "../controls";
import { ColorField } from "./ColorField";
import {
  APPEARANCE_PRESETS,
  COLOR_FIELDS,
  CUSTOM_BACKGROUND_MAX_LENGTH,
  FONT_OPTIONS,
  useAppearanceStore,
  type AppearancePreset,
} from "../../store/appearanceStore";
import { DEFAULT_ACCENT, useAccentStore } from "../../store/accentStore";
import { useIsDarkTheme } from "../../store/customizationStore";
import type {
  AppearanceValues,
  MotionMode,
  PlayerBarPosition,
  PlayerBarStyle,
  SidebarPosition,
  WindowControlsSide,
} from "../../lib/appearance";

function PresetSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const presetId = useAppearanceStore((state) => state.presetId);
  const applyValues = useAppearanceStore((state) => state.applyValues);
  const resetAll = useAppearanceStore((state) => state.resetAll);
  const setAccent = useAccentStore((state) => state.setAccent);

  const applyPreset = (preset: AppearancePreset) => {
    // Presets restyle the theme only: keep the user's layout choices
    // (sidebar, player bar, home sections, lyrics, custom CSS, intro).
    const current = useAppearanceStore.getState();
    const preserved: AppearanceValues = {
      ...preset.values,
      customCss: current.customCss,
      introEnabled: current.introEnabled,
      sidebarWidth: current.sidebarWidth,
      sidebarPosition: current.sidebarPosition,
      playerBarPosition: current.playerBarPosition,
      playerBarStyle: current.playerBarStyle,
      windowControlsSide: current.windowControlsSide,
      homeSectionOrder: current.homeSectionOrder,
      homeHiddenSections: current.homeHiddenSections,
      lyricsFontScale: current.lyricsFontScale,
      lyricsInactiveOpacity: current.lyricsInactiveOpacity,
      lyricsInactiveBlur: current.lyricsInactiveBlur,
      lyricsFontId: current.lyricsFontId,
      lyricsCustomFont: current.lyricsCustomFont,
      lyricsWeight: current.lyricsWeight,
      lyricsAlign: current.lyricsAlign,
      lyricsGlow: current.lyricsGlow,
      lyricsFogTop: current.lyricsFogTop,
      lyricsFogBottom: current.lyricsFogBottom,
    };
    applyValues(preserved, preset.id);
    setAccent(preset.accent);
  };

  const reset = () => {
    resetAll();
    setAccent(DEFAULT_ACCENT);
  };

  return (
    <SettingSection
      label={t("settings.studio.presets.title")}
      action={
        <button
          type="button"
          onClick={reset}
          className="cursor-pointer rounded-control border-0 bg-fill px-[10px] py-[5px] text-caption font-[600] text-text-secondary transition-colors hover:bg-fill-hover hover:text-text-primary"
        >
          {t("settings.studio.reset")}
        </button>
      }
    >
      <SettingBlock
        title={t("settings.studio.presets.title")}
        description={t("settings.studio.presets.description")}
        titleKey="settings.studio.presets.title"
        descKey="settings.studio.presets.description"
        searchQuery={searchQuery}
      >
        <div className="flex flex-wrap gap-[8px]">
          {APPEARANCE_PRESETS.map((preset) => {
            const active = presetId === preset.id;
            const surface = preset.values.colors.bgSurface || "#0a0a0a";
            const panel = preset.values.colors.bgPanel || "#1a1a1a";
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyPreset(preset)}
                className={cn(
                  "flex w-[108px] cursor-pointer flex-col gap-[6px] rounded-item border-0 bg-transparent p-0 text-left",
                  active && "ring-2 ring-text-primary",
                )}
              >
                <span
                  className="flex h-[46px] w-full items-end gap-[4px] overflow-hidden rounded-control p-[6px]"
                  style={{
                    background: `linear-gradient(135deg, ${surface}, ${panel})`,
                  }}
                >
                  <span
                    className="h-[10px] w-[26px] rounded-full"
                    style={{ backgroundColor: preset.accent }}
                  />
                  <span className="mb-[2px] h-[4px] w-[30px] rounded-full bg-white/50" />
                </span>
                <span className="px-[2px] text-caption font-[600] text-text-primary">
                  {preset.name}
                </span>
              </button>
            );
          })}
        </div>
      </SettingBlock>
    </SettingSection>
  );
}

function ColorsSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const dark = useIsDarkTheme();
  const colors = useAppearanceStore((state) => state.colors);
  const setColor = useAppearanceStore((state) => state.setColor);

  return (
    <SettingSection label={t("settings.studio.colors.title")}>
      {COLOR_FIELDS.map((field) => (
        <SettingRow
          key={field.key}
          title={t(field.labelKey)}
          titleKey={field.labelKey}
          searchQuery={searchQuery}
          control={
            <ColorField
              label={t(field.labelKey)}
              value={colors[field.key]}
              fallbackHex={dark ? field.fallbackDark : field.fallbackLight}
              onChange={(value) => setColor(field.key, value)}
            />
          }
        />
      ))}
    </SettingSection>
  );
}

function TypographySection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const fontId = useAppearanceStore((state) => state.fontId);
  const setFont = useAppearanceStore((state) => state.setFont);
  const customFont = useAppearanceStore((state) => state.customFont);
  const setCustomFont = useAppearanceStore((state) => state.setCustomFont);
  const uiScale = useAppearanceStore((state) => state.uiScale);
  const setUiScale = useAppearanceStore((state) => state.setUiScale);

  return (
    <SettingSection label={t("settings.studio.typography.title")}>
      <SettingRow
        title={t("settings.studio.font.title")}
        description={t("settings.studio.font.description")}
        titleKey="settings.studio.font.title"
        descKey="settings.studio.font.description"
        searchQuery={searchQuery}
        control={
          <MenuSelect
            options={FONT_OPTIONS.map((font) => ({
              value: font.id,
              label: font.label,
            }))}
            value={fontId}
            onChange={setFont}
            className="min-w-[170px]"
            aria-label={t("settings.studio.font.title")}
          />
        }
      />
      {fontId === "custom" ? (
        <SettingRow
          title={t("settings.studio.font_custom.title")}
          description={t("settings.studio.font_custom.description")}
          titleKey="settings.studio.font_custom.title"
          descKey="settings.studio.font_custom.description"
          searchQuery={searchQuery}
          control={
            <TextInput
              size="sm"
              value={customFont}
              placeholder={t("settings.studio.font_custom.placeholder")}
              onChange={(event) => setCustomFont(event.target.value)}
              className="w-[200px]"
              aria-label={t("settings.studio.font_custom.title")}
            />
          }
        />
      ) : null}
      <SettingRow
        title={t("settings.studio.ui_scale.title")}
        description={t("settings.studio.ui_scale.description")}
        titleKey="settings.studio.ui_scale.title"
        descKey="settings.studio.ui_scale.description"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={Math.round(uiScale * 100)}
              min={80}
              max={130}
              step={5}
              formatValue={(value) => `${value}%`}
              onChange={(value) => setUiScale(value / 100)}
              ariaLabel={t("settings.studio.ui_scale.title")}
            />
          </div>
        }
      />
    </SettingSection>
  );
}

function FrameSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const sidebarWidth = useAppearanceStore((state) => state.sidebarWidth);
  const setSidebarWidth = useAppearanceStore((state) => state.setSidebarWidth);
  const sidebarPosition = useAppearanceStore((state) => state.sidebarPosition);
  const setSidebarPosition = useAppearanceStore(
    (state) => state.setSidebarPosition,
  );
  const playerBarPosition = useAppearanceStore(
    (state) => state.playerBarPosition,
  );
  const setPlayerBarPosition = useAppearanceStore(
    (state) => state.setPlayerBarPosition,
  );
  const playerBarStyle = useAppearanceStore((state) => state.playerBarStyle);
  const setPlayerBarStyle = useAppearanceStore(
    (state) => state.setPlayerBarStyle,
  );
  const windowControlsSide = useAppearanceStore(
    (state) => state.windowControlsSide,
  );
  const setWindowControlsSide = useAppearanceStore(
    (state) => state.setWindowControlsSide,
  );

  return (
    <SettingSection label={t("settings.studio.frame.title")}>
      <SettingRow
        title={t("settings.studio.sidebar_width.title")}
        description={t("settings.studio.sidebar_width.description")}
        titleKey="settings.studio.sidebar_width.title"
        descKey="settings.studio.sidebar_width.description"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={sidebarWidth}
              min={56}
              max={260}
              step={4}
              unit="px"
              onChange={setSidebarWidth}
              ariaLabel={t("settings.studio.sidebar_width.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.sidebar_position.title")}
        titleKey="settings.studio.sidebar_position.title"
        searchQuery={searchQuery}
        control={
          <SegmentedControl<SidebarPosition>
            options={[
              { value: "left", label: t("settings.studio.position_left") },
              { value: "right", label: t("settings.studio.position_right") },
            ]}
            value={sidebarPosition}
            onChange={setSidebarPosition}
            ariaLabel={t("settings.studio.sidebar_position.title")}
          />
        }
      />
      <SettingRow
        title={t("settings.studio.player_position.title")}
        titleKey="settings.studio.player_position.title"
        searchQuery={searchQuery}
        control={
          <SegmentedControl<PlayerBarPosition>
            options={[
              { value: "bottom", label: t("settings.studio.player_bottom") },
              { value: "top", label: t("settings.studio.player_top") },
            ]}
            value={playerBarPosition}
            onChange={setPlayerBarPosition}
            ariaLabel={t("settings.studio.player_position.title")}
          />
        }
      />
      <SettingRow
        title={t("settings.studio.player_style.title")}
        titleKey="settings.studio.player_style.title"
        searchQuery={searchQuery}
        control={
          <SegmentedControl<PlayerBarStyle>
            options={[
              { value: "classic", label: t("settings.studio.style_classic") },
              { value: "floating", label: t("settings.studio.style_floating") },
            ]}
            value={playerBarStyle}
            onChange={setPlayerBarStyle}
            ariaLabel={t("settings.studio.player_style.title")}
          />
        }
      />
      <SettingRow
        title={t("settings.studio.controls_side.title")}
        titleKey="settings.studio.controls_side.title"
        searchQuery={searchQuery}
        control={
          <SegmentedControl<WindowControlsSide>
            options={[
              { value: "right", label: t("settings.studio.position_right") },
              { value: "left", label: t("settings.studio.position_left") },
            ]}
            value={windowControlsSide}
            onChange={setWindowControlsSide}
            ariaLabel={t("settings.studio.controls_side.title")}
          />
        }
      />
    </SettingSection>
  );
}

const HOME_SECTION_LABEL_KEYS: Record<string, string> = {
  wave: "settings.studio.home_section_wave",
  mixes: "settings.studio.home_section_mixes",
  albums: "settings.studio.home_section_albums",
  listeningNow: "settings.studio.home_section_listening_now",
  recent: "settings.studio.home_section_recent",
  mostListened: "settings.studio.home_section_most_listened",
  mostSaved: "settings.studio.home_section_most_saved",
};

function HomeSectionsSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const homeSectionOrder = useAppearanceStore(
    (state) => state.homeSectionOrder,
  );
  const homeHiddenSections = useAppearanceStore(
    (state) => state.homeHiddenSections,
  );
  const setHomeSectionVisible = useAppearanceStore(
    (state) => state.setHomeSectionVisible,
  );
  const moveHomeSection = useAppearanceStore((state) => state.moveHomeSection);

  const moveButtonClass =
    "flex h-[28px] w-[28px] shrink-0 cursor-pointer items-center justify-center rounded-control border-0 bg-fill text-caption text-text-secondary transition-colors hover:bg-fill-hover hover:text-text-primary disabled:pointer-events-none disabled:opacity-35";

  return (
    <SettingSection label={t("settings.studio.home.title")}>
      {homeSectionOrder.map((id, index) => {
        const labelKey = HOME_SECTION_LABEL_KEYS[id] ?? id;
        const visible = !homeHiddenSections.includes(id);
        return (
          <SettingRow
            key={id}
            title={t(labelKey)}
            titleKey={labelKey}
            searchQuery={searchQuery}
            control={
              <div className="flex shrink-0 items-center gap-[6px]">
                <button
                  type="button"
                  aria-label={`${t("settings.studio.move_up")}: ${t(labelKey)}`}
                  disabled={index === 0}
                  onClick={() => moveHomeSection(id, "up")}
                  className={moveButtonClass}
                >
                  {"\u2191"}
                </button>
                <button
                  type="button"
                  aria-label={`${t("settings.studio.move_down")}: ${t(labelKey)}`}
                  disabled={index === homeSectionOrder.length - 1}
                  onClick={() => moveHomeSection(id, "down")}
                  className={moveButtonClass}
                >
                  {"\u2193"}
                </button>
                <ToggleSwitch
                  checked={visible}
                  onChange={(next) => setHomeSectionVisible(id, next)}
                />
              </div>
            }
          />
        );
      })}
    </SettingSection>
  );
}

function LyricsSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const lyricsFontScale = useAppearanceStore((state) => state.lyricsFontScale);
  const setLyricsFontScale = useAppearanceStore(
    (state) => state.setLyricsFontScale,
  );
  const lyricsInactiveOpacity = useAppearanceStore(
    (state) => state.lyricsInactiveOpacity,
  );
  const setLyricsInactiveOpacity = useAppearanceStore(
    (state) => state.setLyricsInactiveOpacity,
  );
  const lyricsInactiveBlur = useAppearanceStore(
    (state) => state.lyricsInactiveBlur,
  );
  const setLyricsInactiveBlur = useAppearanceStore(
    (state) => state.setLyricsInactiveBlur,
  );
  const lyricsFontId = useAppearanceStore((state) => state.lyricsFontId);
  const setLyricsFont = useAppearanceStore((state) => state.setLyricsFont);
  const lyricsCustomFont = useAppearanceStore(
    (state) => state.lyricsCustomFont,
  );
  const setLyricsCustomFont = useAppearanceStore(
    (state) => state.setLyricsCustomFont,
  );
  const lyricsWeight = useAppearanceStore((state) => state.lyricsWeight);
  const setLyricsWeight = useAppearanceStore((state) => state.setLyricsWeight);
  const lyricsAlign = useAppearanceStore((state) => state.lyricsAlign);
  const setLyricsAlign = useAppearanceStore((state) => state.setLyricsAlign);
  const lyricsGlow = useAppearanceStore((state) => state.lyricsGlow);
  const setLyricsGlow = useAppearanceStore((state) => state.setLyricsGlow);
  const lyricsFogTop = useAppearanceStore((state) => state.lyricsFogTop);
  const lyricsFogBottom = useAppearanceStore((state) => state.lyricsFogBottom);
  const setLyricsFog = useAppearanceStore((state) => state.setLyricsFog);

  return (
    <SettingSection label={t("settings.studio.lyrics.title")}>
      <SettingRow
        title={t("settings.studio.lyrics_family.title")}
        description={t("settings.studio.lyrics_family.description")}
        titleKey="settings.studio.lyrics_family.title"
        descKey="settings.studio.lyrics_family.description"
        searchQuery={searchQuery}
        control={
          <MenuSelect
            options={FONT_OPTIONS.map((font) => ({
              value: font.id,
              label: font.label,
            }))}
            value={lyricsFontId}
            onChange={setLyricsFont}
            className="min-w-[170px]"
            aria-label={t("settings.studio.lyrics_family.title")}
          />
        }
      />
      {lyricsFontId === "custom" ? (
        <SettingRow
          title={t("settings.studio.lyrics_custom_font.title")}
          titleKey="settings.studio.lyrics_custom_font.title"
          searchQuery={searchQuery}
          control={
            <TextInput
              size="sm"
              value={lyricsCustomFont}
              placeholder={t("settings.studio.font_custom.placeholder")}
              onChange={(event) => setLyricsCustomFont(event.target.value)}
              className="w-[200px]"
              aria-label={t("settings.studio.lyrics_custom_font.title")}
            />
          }
        />
      ) : null}
      <SettingRow
        title={t("settings.studio.lyrics_weight.title")}
        titleKey="settings.studio.lyrics_weight.title"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={lyricsWeight}
              min={400}
              max={900}
              step={100}
              onChange={setLyricsWeight}
              ariaLabel={t("settings.studio.lyrics_weight.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.lyrics_align.title")}
        description={t("settings.studio.lyrics_align.description")}
        titleKey="settings.studio.lyrics_align.title"
        descKey="settings.studio.lyrics_align.description"
        searchQuery={searchQuery}
        control={
          <SegmentedControl<AppearanceValues["lyricsAlign"]>
            options={[
              { value: "auto", label: t("settings.studio.lyrics_align_auto") },
              { value: "start", label: t("settings.studio.position_left") },
              {
                value: "center",
                label: t("settings.studio.lyrics_align_center"),
              },
              { value: "end", label: t("settings.studio.position_right") },
            ]}
            value={lyricsAlign}
            onChange={setLyricsAlign}
            ariaLabel={t("settings.studio.lyrics_align.title")}
          />
        }
      />
      <SettingRow
        title={t("settings.studio.lyrics_font.title")}
        description={t("settings.studio.lyrics_font.description")}
        titleKey="settings.studio.lyrics_font.title"
        descKey="settings.studio.lyrics_font.description"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={Math.round(lyricsFontScale * 100)}
              min={80}
              max={160}
              step={5}
              formatValue={(value) => `${value}%`}
              onChange={(value) => setLyricsFontScale(value / 100)}
              ariaLabel={t("settings.studio.lyrics_font.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.lyrics_opacity.title")}
        titleKey="settings.studio.lyrics_opacity.title"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={Math.round(lyricsInactiveOpacity * 100)}
              min={5}
              max={90}
              step={5}
              formatValue={(value) => `${value}%`}
              onChange={(value) => setLyricsInactiveOpacity(value / 100)}
              ariaLabel={t("settings.studio.lyrics_opacity.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.lyrics_blur.title")}
        titleKey="settings.studio.lyrics_blur.title"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={lyricsInactiveBlur}
              min={0}
              max={4}
              step={0.2}
              formatValue={(value) => `${value.toFixed(1)}px`}
              onChange={setLyricsInactiveBlur}
              ariaLabel={t("settings.studio.lyrics_blur.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.lyrics_glow.title")}
        description={t("settings.studio.lyrics_glow.description")}
        titleKey="settings.studio.lyrics_glow.title"
        descKey="settings.studio.lyrics_glow.description"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={Math.round(lyricsGlow * 100)}
              min={0}
              max={200}
              step={10}
              formatValue={(value) => `${value}%`}
              onChange={(value) => setLyricsGlow(value / 100)}
              ariaLabel={t("settings.studio.lyrics_glow.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.lyrics_fog_top.title")}
        titleKey="settings.studio.lyrics_fog_top.title"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={lyricsFogTop}
              min={0}
              max={40}
              step={2}
              unit="%"
              onChange={(value) => setLyricsFog(value, lyricsFogBottom)}
              ariaLabel={t("settings.studio.lyrics_fog_top.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.lyrics_fog_bottom.title")}
        titleKey="settings.studio.lyrics_fog_bottom.title"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={lyricsFogBottom}
              min={0}
              max={40}
              step={2}
              unit="%"
              onChange={(value) => setLyricsFog(lyricsFogTop, value)}
              ariaLabel={t("settings.studio.lyrics_fog_bottom.title")}
            />
          </div>
        }
      />
    </SettingSection>
  );
}

function LayoutSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const radiusScale = useAppearanceStore((state) => state.radiusScale);
  const setRadiusScale = useAppearanceStore((state) => state.setRadiusScale);
  const glassBlur = useAppearanceStore((state) => state.glassBlur);
  const setGlassBlur = useAppearanceStore((state) => state.setGlassBlur);
  const motion = useAppearanceStore((state) => state.motion);
  const setMotion = useAppearanceStore((state) => state.setMotion);
  const introEnabled = useAppearanceStore((state) => state.introEnabled);
  const setIntroEnabled = useAppearanceStore((state) => state.setIntroEnabled);
  const gamingMode = useAppearanceStore((state) => state.gamingMode);
  const setGamingMode = useAppearanceStore((state) => state.setGamingMode);

  return (
    <SettingSection label={t("settings.studio.layout.title")}>
      <SettingRow
        title={t("settings.studio.radius.title")}
        description={t("settings.studio.radius.description")}
        titleKey="settings.studio.radius.title"
        descKey="settings.studio.radius.description"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={Math.round(radiusScale * 100)}
              min={0}
              max={200}
              step={10}
              formatValue={(value) => `${value}%`}
              onChange={(value) => setRadiusScale(value / 100)}
              ariaLabel={t("settings.studio.radius.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.blur.title")}
        description={t("settings.studio.blur.description")}
        titleKey="settings.studio.blur.title"
        descKey="settings.studio.blur.description"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={glassBlur}
              min={0}
              max={40}
              step={2}
              unit="px"
              onChange={setGlassBlur}
              ariaLabel={t("settings.studio.blur.title")}
            />
          </div>
        }
      />
      <SettingRow
        title={t("settings.studio.motion.title")}
        description={t("settings.studio.motion.description")}
        titleKey="settings.studio.motion.title"
        descKey="settings.studio.motion.description"
        searchQuery={searchQuery}
        control={
          <SegmentedControl<MotionMode>
            options={[
              { value: "full", label: t("settings.studio.motion_full") },
              { value: "reduced", label: t("settings.studio.motion_reduced") },
            ]}
            value={motion}
            onChange={setMotion}
            ariaLabel={t("settings.studio.motion.title")}
          />
        }
      />
      <SettingRow
        title={t("settings.studio.gaming.title")}
        description={t("settings.studio.gaming.description")}
        titleKey="settings.studio.gaming.title"
        descKey="settings.studio.gaming.description"
        searchQuery={searchQuery}
        control={
          <ToggleSwitch checked={gamingMode} onChange={setGamingMode} />
        }
      />
      <SettingRow
        title={t("settings.studio.intro.title")}
        description={t("settings.studio.intro.description")}
        titleKey="settings.studio.intro.title"
        descKey="settings.studio.intro.description"
        searchQuery={searchQuery}
        control={
          <ToggleSwitch checked={introEnabled} onChange={setIntroEnabled} />
        }
      />
    </SettingSection>
  );
}

function CustomCssSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const customCss = useAppearanceStore((state) => state.customCss);
  const setCustomCss = useAppearanceStore((state) => state.setCustomCss);

  return (
    <SettingSection label={t("settings.studio.css.title")}>
      <SettingBlock
        title={t("settings.studio.css.title")}
        description={t("settings.studio.css.description")}
        titleKey="settings.studio.css.title"
        descKey="settings.studio.css.description"
        searchQuery={searchQuery}
      >
        <textarea
          value={customCss}
          placeholder={t("settings.studio.css.placeholder")}
          spellCheck={false}
          aria-label={t("settings.studio.css.title")}
          onChange={(event) => setCustomCss(event.target.value)}
          className="min-h-[120px] w-full resize-y rounded-item bg-fill px-[12px] py-[10px] font-mono text-caption leading-[17px] text-text-primary outline-none placeholder:text-text-tertiary focus:bg-fill-hover"
        />
        {customCss ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setCustomCss("")}
              className="cursor-pointer rounded-control border-0 bg-fill px-[10px] py-[5px] text-caption font-[600] text-text-secondary transition-colors hover:bg-fill-hover hover:text-text-primary"
            >
              {t("settings.studio.css_clear")}
            </button>
          </div>
        ) : null}
      </SettingBlock>
    </SettingSection>
  );
}

function LinerOldUiSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const linerOldUi = useAppearanceStore((state) => state.linerOldUi);
  const setLinerOldUi = useAppearanceStore((state) => state.setLinerOldUi);

  return (
    <SettingSection label={t("settings.studio.liner_old_ui.title")}>
      <SettingRow
        title={t("settings.studio.liner_old_ui.title")}
        description={t("settings.studio.liner_old_ui.description")}
        titleKey="settings.studio.liner_old_ui.title"
        descKey="settings.studio.liner_old_ui.description"
        searchQuery={searchQuery}
        control={<ToggleSwitch checked={linerOldUi} onChange={setLinerOldUi} />}
      />
    </SettingSection>
  );
}

function GlyphSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const glyphEnabled = useAppearanceStore((state) => state.glyphEnabled);
  const setGlyphEnabled = useAppearanceStore((state) => state.setGlyphEnabled);

  return (
    <SettingSection label={t("settings.studio.glyph.title")}>
      <SettingRow
        title={t("settings.studio.glyph.title")}
        description={t("settings.studio.glyph.description")}
        titleKey="settings.studio.glyph.title"
        descKey="settings.studio.glyph.description"
        searchQuery={searchQuery}
        control={
          <ToggleSwitch checked={glyphEnabled} onChange={setGlyphEnabled} />
        }
      />
    </SettingSection>
  );
}

function BackgroundSection({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();
  const customBackground = useAppearanceStore(
    (state) => state.customBackground,
  );
  const customBackgroundBlur = useAppearanceStore(
    (state) => state.customBackgroundBlur,
  );
  const setCustomBackground = useAppearanceStore(
    (state) => state.setCustomBackground,
  );
  const setCustomBackgroundBlur = useAppearanceStore(
    (state) => state.setCustomBackgroundBlur,
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const [tooLarge, setTooLarge] = useState(false);

  const handleFile = (file: File | undefined) => {
    setTooLarge(false);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      if (dataUrl.length > CUSTOM_BACKGROUND_MAX_LENGTH) {
        setTooLarge(true);
        return;
      }
      setCustomBackground(dataUrl);
    };
    reader.onerror = () => setTooLarge(true);
    reader.readAsDataURL(file);
  };

  return (
    <SettingSection label={t("settings.studio.background.title")}>
      <SettingRow
        title={t("settings.studio.background.title")}
        description={t("settings.studio.background.description")}
        titleKey="settings.studio.background.title"
        descKey="settings.studio.background.description"
        searchQuery={searchQuery}
        control={
          <div className="flex items-center gap-[8px]">
            {customBackground ? (
              <img
                src={customBackground}
                alt=""
                className="h-[34px] w-[56px] shrink-0 rounded-control object-cover"
                style={
                  customBackgroundBlur > 0
                    ? { filter: `blur(${customBackgroundBlur}px)` }
                    : undefined
                }
              />
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="hidden"
              aria-label={t("settings.studio.background.choose")}
              onChange={(event) => {
                handleFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="cursor-pointer rounded-control border-0 bg-fill px-[10px] py-[5px] text-caption font-[600] text-text-secondary transition-colors hover:bg-fill-hover hover:text-text-primary"
            >
              {t("settings.studio.background.choose")}
            </button>
            {customBackground ? (
              <button
                type="button"
                onClick={() => {
                  const removed = customBackground;
                  setCustomBackground("");
                  showToast(
                    t("settings.studio.background.removed"),
                    "checkmark",
                    {
                      action: {
                        label: t("common.undo"),
                        onClick: () => setCustomBackground(removed),
                      },
                    },
                  );
                }}
                className="cursor-pointer rounded-control border-0 bg-fill px-[10px] py-[5px] text-caption font-[600] text-text-secondary transition-colors hover:bg-fill-hover hover:text-text-primary"
              >
                {t("settings.studio.background.remove")}
              </button>
            ) : null}
          </div>
        }
      />
      {tooLarge ? (
        <p className="px-[14px] pb-[2px] text-caption text-accent-primary">
          {t("settings.studio.background.too_large")}
        </p>
      ) : null}
      <SettingRow
        title={t("settings.studio.background.blur.title")}
        description={t("settings.studio.background.blur.description")}
        titleKey="settings.studio.background.blur.title"
        descKey="settings.studio.background.blur.description"
        searchQuery={searchQuery}
        control={
          <div className="w-[210px]">
            <Slider
              value={customBackgroundBlur}
              min={0}
              max={100}
              step={2}
              unit="px"
              onChange={setCustomBackgroundBlur}
              ariaLabel={t("settings.studio.background.blur.title")}
            />
          </div>
        }
      />
    </SettingSection>
  );
}

export function AppearanceStudio({ searchQuery }: { searchQuery?: string }) {
  return (
    <>
      <PresetSection searchQuery={searchQuery} />
      <ColorsSection searchQuery={searchQuery} />
      <TypographySection searchQuery={searchQuery} />
      <LayoutSection searchQuery={searchQuery} />
      <FrameSection searchQuery={searchQuery} />
      <HomeSectionsSection searchQuery={searchQuery} />
      <LyricsSection searchQuery={searchQuery} />
      <LinerOldUiSection searchQuery={searchQuery} />
      <GlyphSection searchQuery={searchQuery} />
      <BackgroundSection searchQuery={searchQuery} />
      <CustomCssSection searchQuery={searchQuery} />
    </>
  );
}
