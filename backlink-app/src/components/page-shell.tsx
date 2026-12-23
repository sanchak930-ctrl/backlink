import type { ReactNode } from "react";

// Sites (outer dots) linking to one website (centre). x, y, radius.
const NODES = [
  [48, 62, 9], [128, 24, 6], [232, 40, 12], [318, 26, 6], [372, 98, 9],
  [338, 178, 13], [246, 214, 7], [138, 206, 11], [44, 160, 7],
];

function LinkMap() {
  return (
    <svg viewBox="0 0 420 236" aria-hidden="true" className="hidden w-full max-w-md justify-self-end lg:block">
      <g fill="none" stroke="#4d8a72" strokeWidth="1.5">
        {NODES.map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y} Q${(x + 204) / 2} ${y} 204 120`} />
        ))}
      </g>
      {NODES.map(([x, y, r], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={i % 3 === 2 ? "#f3b48b" : "#8fc7ae"} />
      ))}
      <circle cx="204" cy="120" r="36" fill="#0f2a22" />
      <circle cx="204" cy="120" r="28" fill="#ffffff" />
      <g fill="none" stroke="#14573f" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-45 204 120)">
        <path d="M201 113h-5a7 7 0 0 0 0 14h5M207 113h5a7 7 0 0 1 0 14h-5M199 120h10" />
      </g>
    </svg>
  );
}

export function PageShell({ note, children }: { note?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="bg-band text-white">
        <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-28 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="text-lg font-bold tracking-tight">Backlink Outreach</p>
            {note && <div className="text-sm text-[#c3d9ce]">{note}</div>}
          </div>
          <div className="mt-10 grid items-center gap-10 lg:mt-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h1 className="max-w-xl text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
                Find and email sites that could link to you
              </h1>
              <p className="mt-5 max-w-lg text-lg text-[#c3d9ce]">
                Enter a website to see who links to it, then ask those sites to link to yours.
              </p>
            </div>
            <LinkMap />
          </div>
        </div>
      </header>
      <main className="mx-auto -mt-16 w-full max-w-6xl px-4 pb-20 sm:px-6">{children}</main>
    </>
  );
}
