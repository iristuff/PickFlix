import type { ReactNode } from "react";

interface Props {
  /** One line, or two letterboard rows. */
  text: string | readonly [string, string];
  label?: ReactNode;
  /** Small print under the text; on the big sign it becomes a third letterboard row. */
  sub?: ReactNode;
  size?: "sm" | "md" | "xl";
  className?: string;
  ariaLabel?: string;
  headingId?: string;
  lightsMoving?: boolean;
}

/**
 * The cinema marquee: a black frame lined with warm bulbs around a white letterboard.
 * `xl` is the full sign (bulbs on all four sides, one row per line); `md`/`sm` are the
 * small room-code signs used in the room header and the invite gate.
 */
export function Marquee({ text, label, sub, size = "md", className = "", ariaLabel, headingId, lightsMoving = false }: Props) {
  const xl = size === "xl";
  const rows = typeof text === "string" ? [text] : [text[0], text[1]];
  const content = xl ? (
    rows.map((row) => (
      <span key={row} className="marquee__row">
        {row}
      </span>
    ))
  ) : typeof text === "string" ? (
    text
  ) : (
    <>
      <span>{text[0]} </span>
      <span>{text[1]}</span>
    </>
  );

  return (
    <div className={`marquee marquee--${size} ${className}`} data-lights-moving={xl ? lightsMoving : undefined}>
      {xl ? (
        <>
          <span className="marquee__bulbs marquee__bulbs--start" aria-hidden="true" />
          <span className="marquee__bulbs marquee__bulbs--end" aria-hidden="true" />
        </>
      ) : null}
      <div className="marquee__panel">
        {label ? <p className="marquee__label">{label}</p> : null}
        {headingId ? (
          <h1 id={headingId} className="marquee__text">
            {content}
          </h1>
        ) : (
          <p className="marquee__text">
            {ariaLabel ? <span className="sr-only">{ariaLabel}</span> : null}
            <span aria-hidden={ariaLabel ? true : undefined}>{content}</span>
          </p>
        )}
        {sub ? (
          xl ? (
            <p className="marquee__text">
              <span className="marquee__row">{sub}</span>
            </p>
          ) : (
            <p className="marquee__sub">{sub}</p>
          )
        ) : null}
      </div>
    </div>
  );
}
