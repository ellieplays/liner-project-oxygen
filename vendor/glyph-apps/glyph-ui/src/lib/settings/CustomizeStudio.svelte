<script lang="ts">
  // Settings, Appearance, Customize: the built-in customization studio.
  // Every control writes config.ui.customize; App.svelte turns that into
  // a built-in look (customize.ts) and the theme colour overrides.
  import { app } from "../state.svelte";
  import { t } from "../i18n.svelte";
  import Row from "./Row.svelte";
  import Rows from "./Rows.svelte";
  import Segmented from "./Segmented.svelte";
  import VisualCard from "./VisualCard.svelte";
  import ThinBar from "../components/ThinBar.svelte";
  import { tip } from "../ui.svelte";
  import { css, themeColors } from "../theme";
  import { safeSkinCss } from "../skin";
  import {
    CUSTOMIZE_CSS_MAX, CUSTOMIZE_PRESETS, sanitizeCustomize,
    type CustomizePreset,
  } from "../customize";
  import type { GlyphCustomize } from "../api/types";

  const cz = $derived(sanitizeCustomize(app.config.ui.customize));
  const theme = $derived(themeColors(app.config.visuals.theme));
  const accentNow = $derived(cz.accent ?? css(theme.accent));
  const bgNow = $derived(cz.bg ?? css(theme.base));

  let cssDraft = $state(app.config.ui.customize?.css ?? "");
  let cssError = $state(false);
  let shareText = $state("");
  let status = $state("");

  function update(patch: Partial<GlyphCustomize>) {
    status = "";
    app.setConfig((cfg) => {
      const next = sanitizeCustomize({ ...(cfg.ui.customize ?? {}), ...patch });
      if (!("preset" in patch)) delete next.preset;
      cfg.ui.customize = next;
    });
  }

  function applyPreset(p: CustomizePreset) {
    status = "";
    app.setConfig((cfg) => {
      cfg.ui.customize = sanitizeCustomize({ ...p.values, css: cfg.ui.customize?.css });
    });
  }

  const f01 = (v: number, min: number, max: number) => Math.min(1, Math.max(0, (v - min) / (max - min)));
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  const panelAlpha = $derived(cz.panelAlpha ?? 1);
  const blur = $derived(cz.blur ?? 0);
  const borderAlpha = $derived(cz.borderAlpha ?? 0.12);
  const radius = $derived(cz.radius ?? 1);
  const spacing = $derived(cz.spacing ?? 1);
  const fontWeight = $derived(cz.fontWeight ?? 480);
  const tracking = $derived(cz.letterSpacing ?? 0);

  const PARTS: { part: string; key: string }[] = [
    { part: "covers", key: "sp.customize.radii.covers" },
    { part: "buttons", key: "sp.customize.radii.buttons" },
    { part: "fields", key: "sp.customize.radii.fields" },
    { part: "cards", key: "sp.customize.radii.cards" },
    { part: "menus", key: "sp.customize.radii.menus" },
    { part: "dialogs", key: "sp.customize.radii.dialogs" },
    { part: "player", key: "sp.customize.radii.player" },
  ];

  function applyCss() {
    if (cssDraft.length > CUSTOMIZE_CSS_MAX || (cssDraft.trim() && !safeSkinCss(cssDraft))) {
      cssError = true;
      status = "";
      return;
    }
    cssError = false;
    update({ css: cssDraft });
    status = t("sp.customize.status.css_ok");
  }

  async function copyCode() {
    const code = JSON.stringify(sanitizeCustomize(app.config.ui.customize ?? {}));
    shareText = code;
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      /* the code is in the box as a fallback */
    }
    status = t("sp.customize.status.copied");
  }

  function importCode() {
    let clean: GlyphCustomize | null = null;
    try {
      clean = sanitizeCustomize(JSON.parse(shareText) as unknown);
    } catch {
      clean = null;
    }
    if (!clean || !Object.keys(clean).length) {
      status = t("sp.customize.status.invalid");
      return;
    }
    cssDraft = clean.css ?? "";
    cssError = false;
    app.setConfig((cfg) => {
      cfg.ui.customize = clean;
    });
    status = t("sp.customize.status.imported");
  }

  function resetAll() {
    cssDraft = "";
    cssError = false;
    app.setConfig((cfg) => {
      cfg.ui.customize = {};
    });
    status = t("sp.customize.status.reset");
  }
</script>

<div class="col">
  <VisualCard label={t("sp.customize.presets")} info={t("sp.customize.presets.desc")}>
    <div class="presets">
      {#each CUSTOMIZE_PRESETS as p (p.id)}
        {@const vals = sanitizeCustomize(p.values)}
        <button class="preset" class:on={cz.preset === p.id} aria-pressed={cz.preset === p.id} onclick={() => applyPreset(p)}>
          <span class="pprev" style:background={vals.bg ?? css(theme.base)}>
            <span class="pbar" style:background={vals.accent ?? css(theme.accent)}></span>
            <span class="prow" style:background={vals.accent ?? css(theme.accent)}></span>
          </span>
          <span class="plabel">{t(p.nameKey)}</span>
        </button>
      {/each}
    </div>
  </VisualCard>

  <VisualCard label={t("sp.customize.colors")}>
    <Rows>
      <Row label={t("sp.customize.accent")} info={t("sp.customize.accent.desc")}>
        <div class="bar">
          <label class="swpick" use:tip={t("sp.customize.accent")}>
            <span class="ring" style:background={accentNow}></span>
            <input type="color" aria-label={t("sp.customize.accent")} value={accentNow}
              oninput={(e) => update({ accent: e.currentTarget.value })} />
          </label>
          <span class="mono val wide">{cz.accent ?? t("sp.appearance.solid_color.theme")}</span>
          {#if cz.accent}<button class="mini" onclick={() => update({ accent: "" })}>{t("sp.customize.use_theme")}</button>{/if}
        </div>
      </Row>
      <Row label={t("sp.customize.bg")} info={t("sp.customize.bg.desc")}>
        <div class="bar">
          <label class="swpick" use:tip={t("sp.customize.bg")}>
            <span class="ring" style:background={bgNow}></span>
            <input type="color" aria-label={t("sp.customize.bg")} value={bgNow}
              oninput={(e) => update({ bg: e.currentTarget.value })} />
          </label>
          <span class="mono val wide">{cz.bg ?? t("sp.appearance.solid_color.theme")}</span>
          {#if cz.bg}<button class="mini" onclick={() => update({ bg: "" })}>{t("sp.customize.use_theme")}</button>{/if}
        </div>
      </Row>
      <Row label={t("sp.customize.ink")}>
        <Segmented
          value={cz.ink ?? "auto"}
          options={[
            { value: "auto", label: t("sp.customize.ink.auto") },
            { value: "light", label: t("sp.customize.ink.light") },
            { value: "dark", label: t("sp.customize.ink.dark") },
          ]}
          onpick={(x) => update({ ink: x })}
        />
      </Row>
    </Rows>
  </VisualCard>

  <VisualCard label={t("sp.customize.surfaces")}>
    <Rows>
      <Row label={t("sp.customize.panel_alpha")}>
        <div class="bar">
          <ThinBar ariaLabel={t("sp.customize.panel_alpha")} width={160} step={0.01} value={f01(panelAlpha, 0.3, 1)} onpick={(f) => update({ panelAlpha: 0.3 + f * 0.7 })} />
          <span class="mono val">{pct(panelAlpha)}</span>
        </div>
      </Row>
      <Row label={t("sp.customize.blur")}>
        <div class="bar">
          <ThinBar ariaLabel={t("sp.customize.blur")} width={160} step={0.02} value={blur / 24} onpick={(f) => update({ blur: Math.round(f * 24) })} />
          <span class="mono val">{Math.round(blur)}px</span>
        </div>
      </Row>
      <Row label={t("sp.customize.border")}>
        <div class="bar">
          <ThinBar ariaLabel={t("sp.customize.border")} width={160} step={0.01} value={borderAlpha / 0.4} onpick={(f) => update({ borderAlpha: f * 0.4 })} />
          <span class="mono val">{pct(borderAlpha)}</span>
        </div>
      </Row>
    </Rows>
  </VisualCard>

  <VisualCard label={t("sp.customize.shape")}>
    <Rows>
      <Row label={t("sp.customize.radius")}>
        <div class="bar">
          <ThinBar ariaLabel={t("sp.customize.radius")} width={160} step={0.01} value={radius / 2} onpick={(f) => update({ radius: f * 2 })} />
          <span class="mono val">{pct(radius)}</span>
        </div>
      </Row>
      <Row label={t("sp.customize.spacing")}>
        <div class="bar">
          <ThinBar ariaLabel={t("sp.customize.spacing")} width={160} step={0.01} value={f01(spacing, 0.5, 1.8)} onpick={(f) => update({ spacing: 0.5 + f * 1.3 })} />
          <span class="mono val">{pct(spacing)}</span>
        </div>
      </Row>
      {#each PARTS as p (p.part)}
        {@const eff = cz.radii?.[p.part] ?? radius}
        <Row label={t(p.key)}>
          <div class="bar">
            <ThinBar ariaLabel={t(p.key)} width={160} step={0.01} value={eff / 2.5} onpick={(f) => update({ radii: { ...(cz.radii ?? {}), [p.part]: f * 2.5 } })} />
            <span class="mono val">{pct(eff)}</span>
          </div>
        </Row>
      {/each}
    </Rows>
  </VisualCard>

  <VisualCard label={t("sp.customize.type")}>
    <Rows>
      <Row label={t("sp.customize.weight")}>
        <div class="bar">
          <ThinBar ariaLabel={t("sp.customize.weight")} width={160} step={0.01} value={f01(fontWeight, 300, 700)} onpick={(f) => update({ fontWeight: 300 + f * 400 })} />
          <span class="mono val">{Math.round(fontWeight)}</span>
        </div>
      </Row>
      <Row label={t("sp.customize.tracking")}>
        <div class="bar">
          <ThinBar ariaLabel={t("sp.customize.tracking")} width={160} step={0.01} value={f01(tracking, -0.5, 2)} onpick={(f) => update({ letterSpacing: -0.5 + f * 2.5 })} />
          <span class="mono val">{tracking.toFixed(2)}px</span>
        </div>
      </Row>
    </Rows>
  </VisualCard>

  <VisualCard label={t("sp.customize.player")}>
    <Rows>
      <Row label={t("sp.customize.player")}>
        <Segmented
          value={cz.playerStyle ?? "flush"}
          options={[
            { value: "flush", label: t("sp.customize.player.flush") },
            { value: "floating", label: t("sp.customize.player.floating") },
            { value: "glass", label: t("sp.customize.player.glass") },
          ]}
          onpick={(x) => update({ playerStyle: x })}
        />
      </Row>
    </Rows>
  </VisualCard>

  <VisualCard label={t("sp.customize.css")} info={t("sp.customize.css.desc")}>
    <div class="col2">
      <textarea class="codebox" rows="6" spellcheck="false" bind:value={cssDraft}
        aria-label={t("sp.customize.css")} aria-invalid={cssError}></textarea>
      {#if cssError}<p class="err">{t("sp.customize.css.invalid")}</p>{/if}
      <div class="btnrow">
        <button class="act" onclick={applyCss}>{t("sp.customize.css.apply")}</button>
      </div>
    </div>
  </VisualCard>

  <VisualCard label={t("sp.customize.share")} info={t("sp.customize.share.desc")}>
    <div class="col2">
      <textarea class="codebox" rows="4" spellcheck="false" bind:value={shareText}
        aria-label={t("sp.customize.share")}></textarea>
      <div class="btnrow">
        <button class="act" onclick={copyCode}>{t("sp.customize.copy")}</button>
        <button class="act ghostbtn" onclick={importCode}>{t("sp.customize.import")}</button>
        <button class="act danger" onclick={resetAll}>{t("sp.customize.reset")}</button>
      </div>
      {#if status}<p class="status">{status}</p>{/if}
    </div>
  </VisualCard>
</div>

<style>
  .col { display: flex; flex-direction: column; gap: 14px; }
  .col2 { display: flex; flex-direction: column; gap: 10px; }
  .bar { display: flex; align-items: center; gap: 10px; margin-left: auto; }
  .val { width: 40px; display: flex; justify-content: flex-end; font-size: calc(12px * var(--k)); color: rgba(255, 255, 255, .6); }
  .val.wide { width: auto; min-width: 40px; justify-content: flex-start; }

  .presets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .preset { display: flex; flex-direction: column; align-items: center; gap: 7px; padding: 6px; border-radius: 10px; min-width: 0; transition: background-color .15s ease-out; }
  .preset:hover { background: #18181b; }
  .preset.on { background: #26262b; }
  .pprev { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 8px; overflow: hidden; transition: transform .15s var(--ease); }
  .preset:active .pprev { transform: scale(.97); }
  .pbar { position: absolute; left: 10%; bottom: 14%; width: 34%; height: 16%; border-radius: 3px; }
  .prow { position: absolute; left: 10%; top: 16%; width: 52%; height: 10%; border-radius: 3px; opacity: .75; }
  .plabel { font-size: calc(12px * var(--k)); color: rgba(255, 255, 255, .68); text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; transition: color .15s; }
  .preset:hover .plabel, .preset.on .plabel { color: #fff; }
  .preset.on .plabel { font-weight: 600; }

  .swpick { position: relative; width: 30px; height: 30px; flex: none; cursor: pointer; }
  .swpick .ring { position: absolute; inset: 0; border-radius: 9px; border: 1px solid rgba(255, 255, 255, .18); }
  .swpick input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; margin: 0; padding: 0; border: 0; }

  .mini { padding: 5px 10px; border-radius: 8px; background: rgba(255, 255, 255, .07); font-size: calc(12px * var(--k)); color: rgba(255, 255, 255, .85); transition: background-color .15s ease-out; }
  .mini:hover { background: rgba(255, 255, 255, .13); }

  .codebox { width: 100%; resize: vertical; background: rgba(255, 255, 255, .05); border: 1px solid rgba(255, 255, 255, .1); border-radius: 10px; padding: 10px 12px; font-family: var(--mono); font-size: calc(12px * var(--k)); line-height: 1.45; color: var(--text); user-select: text; }
  .codebox:focus { border-color: rgba(var(--accent-rgb), .6); }
  .codebox[aria-invalid="true"] { border-color: var(--danger); }
  .err { margin: 0; color: var(--danger); font-size: calc(12.5px * var(--k)); line-height: 1.4; }
  .status { margin: 0; color: var(--ok); font-size: calc(12.5px * var(--k)); line-height: 1.4; }

  .btnrow { display: flex; flex-wrap: wrap; gap: 8px; }
  .act { padding: 7px 14px; border-radius: 9px; background: var(--accent); color: #14100f; font-weight: 600; font-size: calc(12.5px * var(--k)); transition: opacity .15s ease-out; }
  .act:hover { opacity: .88; }
  .act.ghostbtn { background: rgba(255, 255, 255, .08); color: var(--text); font-weight: 400; }
  .act.ghostbtn:hover { background: rgba(255, 255, 255, .14); }
  .act.danger { background: transparent; color: var(--danger); font-weight: 400; margin-left: auto; }
  .act.danger:hover { background: rgba(255, 80, 90, .12); opacity: 1; }

  @media (max-width: 400px) {
    .presets { grid-template-columns: repeat(2, 1fr); }
  }
</style>
