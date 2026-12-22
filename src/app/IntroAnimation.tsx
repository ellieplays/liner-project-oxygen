import { useEffect, useState } from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import logo from "@/assets/logo.svg";
import { useTranslation } from "@/languages";
import { useAppearanceStore } from "@/features/settings";

const WORD = "Liner";
/** Time from mount until the overlay dismisses itself. */
const HOLD_MS = 1600;
const EXIT_MS = 450;

const letterContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055, delayChildren: 0.18 } },
};

const letter: Variants = {
  hidden: { y: 16, opacity: 0, filter: "blur(3px)" },
  show: {
    y: 0,
    opacity: 1,
    filter: "blur(0px)",
    transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
  },
};

/**
 * Startup intro: the logo springs in over a soft accent glow, the
 * wordmark letters stagger up, then the whole overlay fades away.
 * Clicking anywhere or pressing any key skips it, and it never plays
 * when the user turned the intro off or asked for reduced motion
 * (Appearance studio setting, this setting, or the OS preference).
 */
export function IntroAnimation() {
  const { t } = useTranslation();
  const introEnabled = useAppearanceStore((state) => state.introEnabled);
  const gamingMode = useAppearanceStore((state) => state.gamingMode);
  const reducedMotion =
    useAppearanceStore((state) => state.motion) === "reduced";
  const [osReducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
        false),
  );
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);

  const skip = !introEnabled || gamingMode || reducedMotion || osReducedMotion;

  useEffect(() => {
    if (skip) {
      setGone(true);
      return;
    }
    const dismiss = () => setLeaving(true);
    const holdTimer = window.setTimeout(dismiss, HOLD_MS);
    window.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("keydown", dismiss, true);
    return () => {
      window.clearTimeout(holdTimer);
      window.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("keydown", dismiss, true);
    };
  }, [skip]);

  // Safety net in case the exit animation is interrupted.
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setGone(true), EXIT_MS + 150);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  if (skip || gone) return null;

  return (
    <AnimatePresence onExitComplete={() => setGone(true)}>
      {!leaving ? (
        <motion.div
          key="intro"
          role="status"
          aria-label={WORD}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-bg-canvas"
          exit={{
            opacity: 0,
            transition: { duration: EXIT_MS / 1000, ease: [0.22, 1, 0.36, 1] },
          }}
        >
          <motion.div
            aria-hidden
            className="absolute size-[220px] rounded-full bg-accent-brand/25 blur-3xl"
            animate={{ opacity: [0.5, 0.9, 0.5], scale: [1, 1.08, 1] }}
            transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity }}
          />
          <div className="relative flex flex-col items-center gap-[14px]">
            <motion.img
              src={logo}
              alt=""
              draggable={false}
              className="theme-logo h-[52px] w-auto"
              initial={{ opacity: 0, scale: 0.8, filter: "blur(8px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
            />
            <motion.div
              aria-hidden
              className="flex overflow-hidden"
              variants={letterContainer}
              initial="hidden"
              animate="show"
            >
              {WORD.split("").map((char, index) => (
                <motion.span
                  key={index}
                  variants={letter}
                  className="font-montserrat text-[34px] leading-none font-[700] text-text-primary"
                >
                  {char}
                </motion.span>
              ))}
            </motion.div>
            <motion.p
              className="m-0 max-w-[320px] text-center text-body text-text-tertiary"
              initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{
                duration: 0.45,
                delay: 0.5,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {t("settings.about.tagline")}
            </motion.p>
            <motion.div
              aria-hidden
              className="mt-[4px] h-[3px] rounded-full bg-accent-brand"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 120, opacity: 1 }}
              transition={{
                duration: 0.7,
                delay: 0.45,
                ease: [0.22, 1, 0.36, 1],
              }}
            />
          </div>
          <span className="absolute bottom-[24px] text-caption text-text-tertiary">
            v{__APP_VERSION__}
          </span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
