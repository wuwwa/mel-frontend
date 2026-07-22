import type { ElementType, HTMLAttributes } from "react";

/**
 * The site's single container + field grid (Müller-Brockmann applied 2026-07-04).
 *
 * <Container> — the ONE outer wrapper. Centres content at the 1600px cap with
 * deliberate, baseline-multiple gutters that grow with the viewport (16 → 32 →
 * 64). Replaces the copy-pasted `mx-auto max-w-[1600px] px-5 min-[810px]:px-11 …`
 * string that used to live in ~10 files.
 *
 * <Grid> — the 12-column field grid. 4 columns on phones, 8 on tablets, 12 on
 * desktop, with baseline-multiple gutters (16 → 24). Children place themselves
 * with `col-span-*` / `col-start-*` (out of 12 at ≥lg). Swiss "never equal
 * margins" is expressed by asymmetric column placement here, not lopsided padding.
 *
 * Both are polymorphic via `as` (e.g. `as="section"`) and forward id / style /
 * className / data-* / aria-* so they drop into existing sections unchanged.
 */
type BoxProps = HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  // allow data-nav-theme and friends on the polymorphic element
  [key: `data-${string}`]: string | undefined;
};

export function Container({ as: As = "div", className = "", children, ...rest }: BoxProps) {
  return (
    <As className={`mx-auto w-full max-w-[1600px] px-4 sm:px-8 lg:px-16 ${className}`} {...rest}>
      {children}
    </As>
  );
}

export function Grid({ as: As = "div", className = "", children, ...rest }: BoxProps) {
  return (
    <As
      className={`grid grid-cols-4 gap-4 sm:grid-cols-8 sm:gap-6 lg:grid-cols-12 ${className}`}
      {...rest}
    >
      {children}
    </As>
  );
}
