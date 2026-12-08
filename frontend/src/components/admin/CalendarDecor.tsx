import type { CSSProperties } from "react";

/**
 * Soft animated background for the calendar panel: drifting colour blobs and small floating shapes.
 * Pure CSS and fully self-contained (no icons, no index.css needed).
 */
const CSS = `
@keyframes caldecor-drift { from { transform: translate(0,0) scale(1); } to { transform: translate(40px,30px) scale(1.12); } }
@keyframes caldecor-float { 0%,100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-16px) rotate(8deg); } }
@media (prefers-reduced-motion: reduce) { .caldecor * { animation: none !important; } }
`;

const blob = (style: CSSProperties): CSSProperties => ({
  position: "absolute",
  borderRadius: "9999px",
  opacity: 0.45,
  filter: "blur(36px)",
  animation: "caldecor-drift 20s ease-in-out infinite alternate",
  ...style,
});

const shape = (style: CSSProperties): CSSProperties => ({
  position: "absolute",
  opacity: 0.35,
  animation: "caldecor-float 11s ease-in-out infinite",
  ...style,
});

const ring = "3px solid rgba(109,74,255,.45)";
const tile = "linear-gradient(135deg,rgba(236,60,143,.55),rgba(109,74,255,.55))";

export function CalendarDecor() {
  return (
    <div aria-hidden="true" className="caldecor pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <style>{CSS}</style>
      <span style={blob({ top: "-10%", left: "-8%", width: "26rem", height: "26rem", background: "radial-gradient(circle,#8b5cf6,transparent 70%)" })} />
      <span style={blob({ top: "30%", right: "-10%", width: "28rem", height: "28rem", background: "radial-gradient(circle,#f472b6,transparent 70%)", animationDuration: "24s" })} />
      <span style={blob({ bottom: "-12%", left: "25%", width: "24rem", height: "24rem", background: "radial-gradient(circle,#22d3ee,transparent 70%)", animationDuration: "21s" })} />

      <span style={shape({ top: "7%", left: "46%", width: 46, height: 46, borderRadius: 9999, border: ring })} />
      <span style={shape({ top: "38%", left: "2%", width: 30, height: 30, borderRadius: 9999, border: ring, animationDelay: "-4s" })} />
      <span style={shape({ top: "12%", right: "5%", width: 30, height: 30, borderRadius: 10, background: tile, animationDelay: "-2s" })} />
      <span style={shape({ bottom: "14%", right: "9%", width: 38, height: 38, borderRadius: 12, background: tile, animationDelay: "-6s" })} />
      <span style={shape({ bottom: "8%", left: "6%", width: 24, height: 24, borderRadius: 8, background: tile, animationDelay: "-8s" })} />
    </div>
  );
}
