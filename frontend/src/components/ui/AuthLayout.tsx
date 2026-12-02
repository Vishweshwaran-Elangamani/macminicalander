import type { ReactNode } from "react";
import { AppLogo, ZBadge } from "./AppLogo";

type Props = {
  tagline: [string, string, string];
  blurb: string;
  note?: string;
  eyebrow: string;
  title: string;
  subtitle: ReactNode;
  children: ReactNode;
};

function HeroArt() {
  return (
    <svg viewBox="0 0 420 300" className="mx-auto w-full max-w-md" aria-hidden="true">
      <defs>
        <linearGradient id="slab" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7a3df0" />
          <stop offset="1" stopColor="#e01f87" />
        </linearGradient>
        <linearGradient id="slab2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b2ab0" />
          <stop offset="1" stopColor="#97247e" />
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="60%" r="55%">
          <stop offset="0" stopColor="#8a3df0" stopOpacity=".55" />
          <stop offset="1" stopColor="#8a3df0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="210" cy="190" rx="200" ry="100" fill="url(#glow)" />
      <g fill="none" stroke="#6f5cff" strokeOpacity=".35">
        <path d="M30 220 L210 290 L390 220" />
        <path d="M60 205 L210 265 L360 205" />
      </g>
      {/* three stacked Mac Mini style slabs */}
      {[0, 1, 2].map((n) => (
        <g key={n} transform={`translate(0 ${-n * 34})`}>
          <path d="M210 200 L330 150 L330 175 L210 225 L90 175 L90 150 Z" fill="url(#slab2)" />
          <path d="M210 100 L330 150 L210 200 L90 150 Z" fill="url(#slab)" opacity={1 - n * 0.12} />
          <path d="M210 200 L210 225 L90 175 L90 150 Z" fill="#1b1260" opacity=".35" />
          <circle cx="300" cy="165" r="3" fill="#fff" opacity=".85" />
        </g>
      ))}
      <rect x="62" y="96" width="16" height="16" rx="3" transform="rotate(45 70 104)" fill="#5b7bff" opacity=".8" />
      <rect x="338" y="66" width="12" height="12" rx="3" transform="rotate(45 344 72)" fill="#f06bc0" opacity=".8" />
    </svg>
  );
}

export function AuthLayout({ tagline, blurb, note, eyebrow, title, subtitle, children }: Props) {
  return (
    <div className="auth-root relative min-h-screen overflow-hidden">
      {/* right-hand lavender panel with a curved, gradient-edged divider */}
      <svg
        className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[56%] lg:block"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e01f87" />
            <stop offset="0.5" stopColor="#7a3df0" />
            <stop offset="1" stopColor="#2f7bff" />
          </linearGradient>
        </defs>
        <path d="M24 0 C6 22 20 52 6 100 L100 100 L100 0 Z" fill="#efedfa" />
        <path
          d="M24 0 C6 22 20 52 6 100"
          fill="none"
          stroke="url(#edge)"
          strokeWidth="5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <div className="relative z-10 mx-auto grid min-h-screen max-w-[1500px] lg:grid-cols-[1.1fr_0.9fr]">
        <section className="hidden flex-col justify-between p-12 text-white lg:flex">
          <div>
            <AppLogo size="md" onDark />
            <h1 className="mt-16 text-5xl font-bold leading-tight tracking-tight">
              {tagline[0]} {tagline[1]}{" "}
              <span className="text-[#f0338f]">{tagline[2]}</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-8 text-white/85">{blurb}</p>
          </div>
          <HeroArt />
          {note ? (
            <p className="max-w-lg text-sm text-white/60">{note}</p>
          ) : (
            <span />
          )}
        </section>

        <section className="flex flex-col items-center justify-center px-5 py-10 sm:px-10">
          <div className="relative w-full max-w-md pt-10">
            <div className="absolute left-1/2 top-0 z-10 flex h-[72px] w-[72px] -translate-x-1/2 items-center justify-center rounded-full bg-white shadow-lg">
              <ZBadge className="h-12 w-12 rounded-2xl text-2xl" />
            </div>
            <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_24px_60px_-20px_rgba(45,27,143,.35)]">
              <div className="h-1 bg-gradient-to-r from-[#2b1a8a] via-brand-purple to-[#e01f87]" />
              <div className="px-7 pb-8 pt-12 sm:px-9">
                <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-brand-purple">
                  {eyebrow}
                </p>
                <h2 className="mt-1 text-center text-3xl font-bold text-brand-navy">{title}</h2>
                <p className="mt-2 text-center text-slate-600">{subtitle}</p>
                {children}
              </div>
            </div>
            <p className="mt-6 text-center text-sm text-slate-600">Secure. Reliable. Always.</p>
            <p className="mt-1 text-center text-xs text-slate-500">
              © 2026 <span className="font-medium text-brand-navy">Relevantz</span> Technology
              Services. All rights reserved.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
