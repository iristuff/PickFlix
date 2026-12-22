import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

interface Props {
  /** Letters on the tiles. Words never break mid-word. */
  text: string;
  label?: ReactNode;
  sub?: ReactNode;
  size?: "sm" | "md" | "xl";
  /** Flip the tiles in one by one (the reveal). */
  spell?: boolean;
  /** Delay before spelling starts, seconds. */
  delay?: number;
  className?: string;
  /** Accessible name for the tile group (defaults to text). */
  ariaLabel?: string;
}

/**
 * The PickFlix sign: popcorn-stripe frame, a strip of chasing bulbs, a
 * butter-lit panel and changeable-letter tiles.
 */
export function Marquee({ text, label, sub, size = "md", spell = false, delay = 0, className = "", ariaLabel }: Props) {
  const reduce = useReducedMotion();
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const longest = Math.max(4, ...words.map((w) => w.length));
  let index = 0;
  return (
    <div className={`marquee marquee--${size} ${className}`} style={{ "--longest": longest } as React.CSSProperties}>
      <div className="marquee__bulbs" aria-hidden="true" />
      <div className="marquee__panel">
        {label ? <div className="marquee__label">{label}</div> : null}
        <div className="marquee__tiles" role="text" aria-label={ariaLabel ?? text}>
          {words.map((word, w) => (
            <span className="marquee__word" key={`${w}-${word}`} aria-hidden="true">
              {[...word].map((ch, c) => {
                const i = index++;
                return spell && !reduce ? (
                  <motion.span
                    key={c}
                    className="tile"
                    initial={{ rotateX: -95, opacity: 0, y: -10 }}
                    animate={{ rotateX: 0, opacity: 1, y: 0 }}
                    transition={{ delay: delay + i * 0.07, type: "spring", stiffness: 380, damping: 18 }}
                  >
                    {ch}
                  </motion.span>
                ) : (
                  <span key={c} className="tile">
                    {ch}
                  </span>
                );
              })}
            </span>
          ))}
        </div>
        {sub ? <div className="marquee__sub">{sub}</div> : null}
      </div>
    </div>
  );
}
