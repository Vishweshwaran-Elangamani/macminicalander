/* eslint-disable react-refresh/only-export-components */
import { useEffect, useLayoutEffect, useState } from "react";

export type TourStep = {
  target: string; // matches data-tour="..." on an element
  title: string;
  text: string;
  page?: string; // page to open when the step is shown
};

type Props = {
  userId: string;
  steps: TourStep[];
  open: boolean;
  onClose: () => void;
  onStep: (page: string) => void;
};

const key = (id: string) => `fabric-tour-done:${id}`;
export function tourSeen(userId: string) {
  try {
    return localStorage.getItem(key(userId)) === "1";
  } catch {
    return false;
  }
}
function markSeen(userId: string) {
  try {
    localStorage.setItem(key(userId), "1");
  } catch {
    /* storage unavailable: tour may show again next time */
  }
}

export function FirstLoginTour({
  userId,
  steps,
  open,
  onClose,
  onStep,
}: Props) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];

  useEffect(() => {
    if (!open) {
      return;
    }

    const timer = window.setTimeout(() => {
      setI(0);
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (open && step?.page) onStep(step.page);
  }, [open, step, onStep]);

  useLayoutEffect(() => {
    if (!open || !step) return;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(
        `[data-tour="${step.target}"]`,
      );
      const r = el?.getBoundingClientRect();
      setRect(r && r.width > 0 ? r : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || !step) return null;
  const last = i === steps.length - 1;
  function finish() {
    markSeen(userId);
    onClose();
  }

  const cardStyle: React.CSSProperties = rect
    ? {
        left: Math.min(rect.right + 18, window.innerWidth - 352),
        top: Math.max(16, rect.top - 12),
      }
    : { left: "50%", top: "50%", transform: "translate(-50%,-50%)" };

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick tour"
    >
      <div className="absolute inset-0" onClick={finish} />
      {rect && (
        <div
          className="pointer-events-none absolute rounded-xl transition-all duration-300"
          style={{
            left: rect.left - 4,
            top: rect.top - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            boxShadow: "0 0 0 9999px rgba(15,10,60,.55), 0 0 0 3px #e01f87",
          }}
        />
      )}
      {!rect && <div className="absolute inset-0 bg-[rgba(15,10,60,.55)]" />}
      <div
        className="absolute w-80 max-w-[calc(100vw-32px)] rounded-2xl border border-white bg-white p-5 shadow-2xl"
        style={cardStyle}
      >
        {rect && (
          <span
            aria-hidden="true"
            className="absolute -left-2 top-7 h-4 w-4 rotate-45 border-b border-l border-white bg-white"
          />
        )}
        <h2 className="text-lg font-bold text-brand-navy">{step.title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{step.text}</p>
        <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-4">
          <button
            onClick={finish}
            className="text-sm font-medium text-slate-500 hover:text-slate-800"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {i > 0 && (
              <button
                onClick={() => setI(i - 1)}
                className="rounded-lg px-3 py-2 text-sm font-bold text-brand-navy hover:bg-slate-100"
              >
                Back
              </button>
            )}
            <button
              onClick={() => (last ? finish() : setI(i + 1))}
              className="rounded-xl bg-brand-purple px-4 py-2 text-sm font-bold text-white"
            >
              {last ? "Finish" : `Next (${i + 1} of ${steps.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
