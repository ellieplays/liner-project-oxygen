import { sidebarNavItems } from "@/features/navigation/data/navigation";
import { useTranslation } from "@/languages";
import { useModalStore } from "@/features/library";
import { Tooltip } from "@/shared/ui";
import { cn } from "@/shared/lib";
import { useAppearanceStore } from "@/features/settings/store/appearanceStore";

export function SidebarSettingsButton() {
  const { t } = useTranslation();
  const settingsOpen = useModalStore((state) => state.settingsOpen);
  const toggleSettings = useModalStore((state) => state.toggleSettings);
  const sidebarWidth = useAppearanceStore((state) => state.sidebarWidth);
  const sidebarPosition = useAppearanceStore((state) => state.sidebarPosition);
  const labeled = sidebarWidth >= 120;

  const settingsItem = sidebarNavItems.find((item) => item.id === "settings");
  if (!settingsItem) return null;

  const Icon = settingsItem.Icon;
  const tooltipLabel = t("common.sidebar.settings") || settingsItem.label;

  return (
    <Tooltip
      content={tooltipLabel}
      side={sidebarPosition === "right" ? "left" : "right"}
      sideOffset={12}
    >
      <button
        type="button"
        aria-pressed={settingsOpen}
        onClick={toggleSettings}
        className={cn(
          "group relative inline-flex items-center rounded-[9px] border-0 p-0 cursor-pointer active:scale-[0.96] transition-[background-color,transform] duration-150",
          labeled
            ? "h-[40px] w-full justify-start gap-[10px] px-[8px]"
            : "h-[36px] w-[44px] justify-center",
          settingsOpen
            ? "bg-white/[0.10]"
            : "bg-transparent hover:bg-white/[0.06]",
        )}
      >
        <Icon
          size={labeled ? 24 : 26}
          className={cn(
            "relative z-10 shrink-0 text-text-primary transition-opacity duration-150 ease-out",
            settingsOpen ? "opacity-100" : "opacity-65 group-hover:opacity-95",
          )}
        />
        {labeled ? (
          <span className="min-w-0 flex-1 truncate text-left text-label font-[500] text-text-primary">
            {tooltipLabel}
          </span>
        ) : null}
      </button>
    </Tooltip>
  );
}
