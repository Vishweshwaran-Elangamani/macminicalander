import { CalendarDays, CalendarRange, Clock3 } from "lucide-react";

/** Soft animated background for the calendar: drifting colour blobs and floating calendar shapes. */
export function CalendarBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <span
        className="cal-blob"
        style={{ top: "-10%", left: "-8%", width: "26rem", height: "26rem", background: "radial-gradient(circle,#8b5cf6,transparent 70%)" }}
      />
      <span
        className="cal-blob"
        style={{ top: "30%", right: "-10%", width: "28rem", height: "28rem", background: "radial-gradient(circle,#f472b6,transparent 70%)", animationDuration: "24s" }}
      />
      <span
        className="cal-blob"
        style={{ bottom: "-12%", left: "25%", width: "24rem", height: "24rem", background: "radial-gradient(circle,#22d3ee,transparent 70%)", animationDuration: "21s" }}
      />

      <CalendarDays className="cal-float" style={{ top: "16%", right: "7%", width: 84, height: 84 }} />
      <Clock3 className="cal-float" style={{ top: "52%", left: "3%", width: 64, height: 64, animationDelay: "-3s" }} />
      <CalendarRange className="cal-float" style={{ bottom: "10%", right: "12%", width: 72, height: 72, animationDelay: "-6s" }} />
      <span className="cal-ring" style={{ top: "8%", left: "42%", width: 56, height: 56 }} />
      <span className="cal-ring" style={{ bottom: "22%", left: "10%", width: 38, height: 38, animationDelay: "-4s" }} />
      <span className="cal-tile" style={{ top: "40%", right: "30%", width: 34, height: 34 }} />
      <span className="cal-tile" style={{ bottom: "6%", left: "55%", width: 26, height: 26, animationDelay: "-5s" }} />
    </div>
  );
}
