import type { ReactNode } from "react";

interface Props {
  text: string | readonly [string, string];
  label?: ReactNode;
  sub?: ReactNode;
  size?: "sm" | "md" | "xl";
  className?: string;
  ariaLabel?: string;
  headingId?: string;
  lightsMoving?: boolean;
}

/** Full-size theatre letterboard, or a quiet printed ticket for room information. */
export function Marquee({ text, label, sub, size = "md", className = "", ariaLabel, headingId, lightsMoving = false }: Props) {
  const content = typeof text === "string" ? text : (
    <>
      <span>{text[0]}{" "}</span>
      <span>{text[1]}</span>
    </>
  );
  return (
    <div className={`marquee marquee--${size} ${className}`} data-lights-moving={size === "xl" ? lightsMoving : undefined}>
      <div className="marquee__panel">
        {label ? <p className="marquee__label">{label}</p> : null}
        {headingId ? (
          <h1 id={headingId} className="marquee__text">{content}</h1>
        ) : (
          <p className="marquee__text">
            {ariaLabel ? <span className="sr-only">{ariaLabel}</span> : null}
            <span aria-hidden={ariaLabel ? true : undefined}>{content}</span>
          </p>
        )}
        {sub ? <p className="marquee__sub">{sub}</p> : null}
      </div>
    </div>
  );
}
