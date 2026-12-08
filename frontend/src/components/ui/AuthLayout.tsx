import { useEffect, useRef, type ReactNode } from "react";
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

/*
 * Real product photo: put a Mac mini image (PNG/WebP/JPG, ideally with a
 * transparent background) at  src/assets/macmini.png  (or .webp / .jpg).
 * It is picked up automatically; without it the drawn illustration is shown.
 */
const photoModules = import.meta.glob("../../assets/macmini.*", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
const MACMINI_PHOTO: string | undefined = Object.values(photoModules)[0];

function HeroPhoto({ src }: { src: string }) {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div
        aria-hidden="true"
        className="absolute inset-x-6 bottom-2 top-10 rounded-full blur-3xl"
        style={{ background: "radial-gradient(closest-side, rgba(138,61,240,.55), transparent)" }}
      />
      <img
        src={src}
        alt="Mac mini"
        className="relative mx-auto w-full select-none object-contain"
        style={{ filter: "drop-shadow(0 28px 30px rgba(0,0,0,.55))", maxHeight: 320 }}
        draggable={false}
      />
    </div>
  );
}

const HERO_CSS = `
@keyframes mm-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-9px); } }
@keyframes mm-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
@keyframes mm-led { 0%,100% { opacity: .25; transform: scale(1); } 50% { opacity: .9; transform: scale(1.5); } }
@keyframes mm-beam { 0%,100% { opacity: .15; } 50% { opacity: .5; } }
@keyframes mm-dash { to { stroke-dashoffset: -24; } }
@keyframes mm-rise { 0% { transform: translateY(0) scale(.6); opacity: 0; } 15% { opacity: .95; } 100% { transform: translateY(-120px) scale(1); opacity: 0; } }
@keyframes mm-radar { 0% { transform: scale(.55); opacity: .65; } 100% { transform: scale(1.35); opacity: 0; } }
@keyframes mm-state { 0%, 28% { opacity: 1; } 33%, 95% { opacity: 0; } 100% { opacity: 1; } }
@keyframes mm-sweep { 0% { transform: translateX(-160px); } 55%, 100% { transform: translateX(260px); } }
.mm-par { transition: transform .25s ease-out; }
.mm-rise { transform-box: fill-box; transform-origin: center; animation: mm-rise 4.2s ease-in infinite; }
.mm-radar { transform-box: fill-box; transform-origin: center; animation: mm-radar 4s ease-out infinite; }
.mm-state { animation: mm-state 9s linear infinite; }
.mm-sweep { animation: mm-sweep 5s ease-in-out infinite; }
.mm-float { animation: mm-float 6s ease-in-out infinite; }
.mm-bob { animation: mm-bob 5s ease-in-out infinite; }
.mm-led { transform-box: fill-box; transform-origin: center; animation: mm-led 2.2s ease-in-out infinite; }
.mm-beam { animation: mm-beam 3s ease-in-out infinite; }
.mm-flow { stroke-dasharray: 5 7; animation: mm-dash 1.6s linear infinite; }
@media (prefers-reduced-motion: reduce) { .mm-float, .mm-bob, .mm-led, .mm-beam, .mm-flow, .mm-rise, .mm-radar, .mm-state, .mm-sweep { animation: none; } .mm-state:not(:first-of-type) { display: none; } }
`;

function Chip({ x, y, label, colour, delay, children }: { x: number; y: number; label: string; colour: string; delay: string; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="mm-bob" style={{ animationDelay: delay }}>
        <rect width="104" height="34" rx="17" fill="#ffffff" fillOpacity=".09" stroke="#ffffff" strokeOpacity=".28" />
        <circle cx="17" cy="17" r="10" fill={colour} />
        <g transform="translate(17 17)" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {children}
        </g>
        <text x="35" y="21.5" fill="#fff" fontSize="12.5" fontWeight="700" fontFamily="inherit">
          {label}
        </text>
      </g>
    </g>
  );
}

function HeroArt() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: MouseEvent) => {
      el.style.setProperty("--mx", String(((e.clientX / window.innerWidth) * 2 - 1).toFixed(3)));
      el.style.setProperty("--my", String(((e.clientY / window.innerHeight) * 2 - 1).toFixed(3)));
    };
    window.addEventListener("mousemove", move);
    return () => window.removeEventListener("mousemove", move);
  }, []);
  return (
    <div ref={ref} style={{ ["--mx" as string]: 0, ["--my" as string]: 0 }}>
      <HeroScene />
    </div>
  );
}

function HeroScene() {
  if (MACMINI_PHOTO) return <HeroPhoto src={MACMINI_PHOTO} />;
  /* Mac mini style desktop, floating, with Book / Run / Release chips around it. */
  return (
    <svg viewBox="0 0 420 340" className="mx-auto w-full max-w-md overflow-visible" aria-hidden="true">
      <style>{HERO_CSS}</style>
      <defs>
        <linearGradient id="mm-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbfbfe" />
          <stop offset=".55" stopColor="#dfe1ea" />
          <stop offset="1" stopColor="#bfc3d2" />
        </linearGradient>
        <linearGradient id="mm-left" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8e93aa" />
          <stop offset="1" stopColor="#b3b7c9" />
        </linearGradient>
        <linearGradient id="mm-right" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d9dbe6" />
          <stop offset="1" stopColor="#a9aec2" />
        </linearGradient>
        <radialGradient id="mm-glow" cx="50%" cy="55%" r="55%">
          <stop offset="0" stopColor="#8a3df0" stopOpacity=".6" />
          <stop offset="1" stopColor="#8a3df0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mm-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#000" stopOpacity=".55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mm-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="mm-beam" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#c04bff" stopOpacity=".7" />
          <stop offset="1" stopColor="#c04bff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="mm-pill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4f35d6" />
          <stop offset="1" stopColor="#d6298a" />
        </linearGradient>
      </defs>

      <g className="mm-par" style={{ transform: "translate(calc(var(--mx) * -6px), calc(var(--my) * -6px))" }}>
      <ellipse cx="210" cy="235" rx="205" ry="100" fill="url(#mm-glow)" />
      {/* radar pulses */}
      <ellipse cx="210" cy="262" rx="150" ry="40" fill="none" stroke="#c04bff" strokeWidth="1.5" className="mm-radar" />
      <ellipse cx="210" cy="262" rx="150" ry="40" fill="none" stroke="#7dd3fc" strokeWidth="1.2" className="mm-radar" style={{ animationDelay: "-2s" }} />
      <ellipse cx="210" cy="284" rx="150" ry="28" fill="url(#mm-shadow)" />
      <g fill="none" stroke="#6f5cff" strokeOpacity=".35">
        <path d="M30 262 L210 332 L390 262" />
        <path d="M62 247 L210 307 L358 247" />
      </g>

      </g>
      {/* orbit ring with a travelling dot */}
      <ellipse cx="210" cy="190" rx="178" ry="62" fill="none" stroke="#a78bfa" strokeOpacity=".35" strokeDasharray="2 6" />
      <circle r="4.5" fill="#ff7ac0">
        <animateMotion dur="9s" repeatCount="indefinite" path="M32 190 A178 62 0 1 1 388 190 A178 62 0 1 1 32 190" />
      </circle>
      <circle r="3.5" fill="#7dd3fc">
        <animateMotion dur="9s" begin="-4.5s" repeatCount="indefinite" path="M32 190 A178 62 0 1 1 388 190 A178 62 0 1 1 32 190" />
      </circle>

      {/* light beam up to the confirmation card */}
      <path d="M170 150 L250 150 L232 58 L188 58 Z" fill="url(#mm-beam)" className="mm-beam" />

      {/* rising particles */}
      {[[150, 0], [185, -1.4], [215, -2.6], [245, -0.8], [275, -3.3], [200, -3.8], [235, -1.9]].map(([x, d], i) => (
        <circle key={i} cx={x} cy={170} r={i % 2 ? 2.2 : 3} fill={i % 3 === 0 ? "#ff7ac0" : i % 3 === 1 ? "#a78bfa" : "#7dd3fc"} className="mm-rise" style={{ animationDelay: `${d}s` }} />
      ))}

      <g className="mm-par" style={{ transform: "translate(calc(var(--mx) * 6px), calc(var(--my) * 6px))" }}>
      <g className="mm-float">
        {/* body */}
        <g strokeLinejoin="round" strokeWidth="6" transform="translate(0 4)">
          <path d="M80 168 L210 223 L210 262 L80 207 Z" fill="url(#mm-left)" stroke="url(#mm-left)" />
          <path d="M210 223 L340 168 L340 207 L210 262 Z" fill="url(#mm-right)" stroke="url(#mm-right)" />
          <path d="M210 113 L340 168 L210 223 L80 168 Z" fill="url(#mm-top)" stroke="url(#mm-top)" />
        </g>
        <g transform="translate(0 4)">
          <path d="M210 113 L340 168 L210 223 L80 168 Z" fill="none" stroke="#fff" strokeOpacity=".55" />
          <path d="M150 168 L210 143 L262 165 L202 190 Z" fill="url(#mm-sheen)" opacity=".5" />
          <clipPath id="mm-clip"><path d="M210 113 L340 168 L210 223 L80 168 Z" /></clipPath>
          <g clipPath="url(#mm-clip)">
            <path className="mm-sweep" d="M120 100 L150 100 L110 240 L80 240 Z" fill="#fff" opacity=".55" />
          </g>
          <g transform="matrix(1 -0.423 0 1 210 223)">
            <rect x="14" y="13" width="15" height="9" rx="4.5" fill="#2b2f45" />
            <rect x="35" y="13" width="15" height="9" rx="4.5" fill="#2b2f45" />
            <rect x="56" y="13" width="15" height="9" rx="4.5" fill="#2b2f45" />
            <rect x="80" y="12" width="22" height="10" rx="2" fill="#2b2f45" />
            <rect x="108" y="11" width="16" height="12" rx="2" fill="#2b2f45" />
          </g>
          <circle cx="150" cy="236" r="3.2" fill="#fff" />
          <circle cx="150" cy="236" r="8" fill="#ff7ac0" className="mm-led" />
        </g>
      </g>

      </g>
      {/* confirmation card */}
      <g className="mm-par" style={{ transform: "translate(calc(var(--mx) * 9px), calc(var(--my) * 9px))" }}>
      <g transform="translate(130 14)">
        <g className="mm-bob" style={{ animationDelay: "-1.2s" }}>
          <rect width="160" height="44" rx="14" fill="#ffffff" fillOpacity=".1" stroke="#ffffff" strokeOpacity=".3" />
          <text x="44" y="19" fill="#fff" fontSize="12.5" fontWeight="700" fontFamily="inherit">Mac Mini #07</text>
          {[
            ["#22c55e", "Booked · 10:00 – 12:00", "0s", "M18 22.5 l4.2 4.2 l8-8.6"],
            ["#0ea5e9", "Running · session active", "-6s", "M21 17 L30 22 L21 27 Z"],
            ["#e01f87", "Released · slot is free", "-3s", "M18 22.5 l4.2 4.2 l8-8.6"],
          ].map(([colour, text, delay, icon]) => (
            <g key={text} className="mm-state" style={{ animationDelay: delay }}>
              <circle cx="24" cy="22" r="12" fill={colour} />
              <path d={icon} stroke="#fff" strokeWidth="2.4" fill={icon.includes("Z") ? "#fff" : "none"} strokeLinecap="round" strokeLinejoin="round" />
              <text x="44" y="34" fill="#c9c3f5" fontSize="10.5" fontFamily="inherit">{text}</text>
            </g>
          ))}
        </g>
      </g>

      </g>
      {/* journey chips */}
      <g className="mm-par" style={{ transform: "translate(calc(var(--mx) * 11px), calc(var(--my) * 11px))" }}>
      <Chip x={6} y={92} label="Book" colour="#6d4aff" delay="-0.4s">
        <rect x="-5" y="-4.5" width="10" height="9" rx="1.8" />
        <path d="M-5 -1h10M-2 -6v3M2 -6v3" />
      </Chip>
      <Chip x={312} y={96} label="Run" colour="#0ea5e9" delay="-2s">
        <path d="M-2.5 -4.5 L4.5 0 L-2.5 4.5 Z" fill="#fff" />
      </Chip>
      <Chip x={304} y={258} label="Release" colour="#e01f87" delay="-3.2s">
        <path d="M-4.5 0.5 l3.2 3.2 l6-6.4" />
      </Chip>
      <path className="mm-flow" d="M110 109 C150 118 150 130 172 140" fill="none" stroke="#c4b5fd" strokeOpacity=".7" strokeWidth="1.5" />
      <path className="mm-flow" d="M312 113 C285 118 275 130 262 142" fill="none" stroke="#7dd3fc" strokeOpacity=".7" strokeWidth="1.5" />

      </g>
      <rect x="26" y="206" width="12" height="12" rx="3" transform="rotate(45 32 212)" fill="#5b7bff" opacity=".85" />
      <rect x="378" y="190" width="10" height="10" rx="2.5" transform="rotate(45 383 195)" fill="#f06bc0" opacity=".85" />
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
