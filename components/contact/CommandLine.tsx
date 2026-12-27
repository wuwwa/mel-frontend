import type { CSSProperties } from "react";

export type InstallCommand = { system: string; command: string };

const FITS_THE_COLUMN = "text-[clamp(0.65rem,3.3vw,1.375rem)] lg:text-[clamp(0.9375rem,1.55vw,1.375rem)]";

export function CommandLine({ commands }: { commands: readonly InstallCommand[] }) {
  return (
    <div className="relative">
      <span aria-hidden className="cmd-rule absolute inset-x-0 top-0 block h-px bg-white/25" />
      <span aria-hidden className="cmd-rule cmd-rule--b absolute inset-x-0 bottom-0 block h-px bg-white/25" />
      <dl className="divide-y divide-white/10">
        {commands.map(({ system, command }) => (
          <div key={system} className="py-6 lg:py-7">
            <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">{system}</dt>
            <dd className={`mt-3 font-mono leading-[1.3] tracking-[-0.02em] [font-variant-ligatures:none] ${FITS_THE_COLUMN}`}>
              <code className="cmd-line cursor-text select-all font-[inherit] text-white" style={{ "--cmd-ch": command.length } as CSSProperties}>
                {command}
              </code>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
