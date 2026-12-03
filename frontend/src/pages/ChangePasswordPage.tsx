import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Eye, EyeOff, LockKeyhole, TriangleAlert, X } from "lucide-react";

type ChangePasswordPageProps = {
  onCancel: () => void;
  onPasswordChanged: () => void;
  /** First-login change: cannot be dismissed. */
  forced?: boolean;
};

type ApiResponse = {
  message?: string;
  detail?: string | string[];
};

type Toast = { kind: "error" | "success"; text: string };

/** Same rules as the hint shown to the user. */
function passwordProblem(current: string, next: string, confirm: string) {
  if (next.length < 12) return "The new password must be at least 12 characters.";
  if (!/[a-z]/.test(next)) return "Add a lowercase letter to the new password.";
  if (!/[A-Z]/.test(next)) return "Add an uppercase letter to the new password.";
  if (!/[0-9]/.test(next)) return "Add a number to the new password.";
  if (!/[^A-Za-z0-9]/.test(next)) return "Add a symbol to the new password.";
  if (next === current) return "The new password must differ from the current one.";
  if (next !== confirm) return "The new password and confirmation do not match.";
  return "";
}

export function ChangePasswordPage({
  onCancel,
  onPasswordChanged,
  forced = false,
}: ChangePasswordPageProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  // Keep the latest callbacks without restarting timers.
  const doneRef = useRef(onPasswordChanged);
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    doneRef.current = onPasswordChanged;
    cancelRef.current = onCancel;
  });

  // Toast: errors disappear after 6 s; success signs the user out after 1.6 s.
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(
      () => {
        if (toast.kind === "success") doneRef.current();
        else setToast(null);
      },
      toast.kind === "success" ? 1600 : 6000,
    );
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Esc closes the dialog (not when the change is required).
  useEffect(() => {
    if (forced) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancelRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [forced]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const problem = passwordProblem(currentPassword, newPassword, confirmPassword);
    if (problem) {
      setToast({ kind: "error", text: problem });
      return;
    }

    setSubmitting(true);
    setToast(null);

    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });

      const data = (await response.json().catch(() => ({}))) as ApiResponse;

      if (!response.ok) {
        throw new Error(
          Array.isArray(data.detail)
            ? data.detail.join(" ")
            : data.detail || "Unable to change password.",
        );
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setToast({ kind: "success", text: "Password changed. Signing you out…" });
    } catch (requestError) {
      setToast({
        kind: "error",
        text:
          requestError instanceof Error
            ? requestError.message
            : "Unable to change password.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const fields = [
    { label: "Current password", value: currentPassword, setValue: setCurrentPassword, autoComplete: "current-password" },
    { label: "New password", value: newPassword, setValue: setNewPassword, autoComplete: "new-password" },
    { label: "Confirm new password", value: confirmPassword, setValue: setConfirmPassword, autoComplete: "new-password" },
  ];

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 ${
        forced ? "auth-root" : "bg-black/60"
      }`}
      onMouseDown={(e) => {
        if (!forced && e.target === e.currentTarget) onCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        className="w-full max-w-md rounded-3xl border border-white bg-white p-6 shadow-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
            <LockKeyhole className="h-6 w-6" />
          </div>
          {!forced && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <h1 id="change-password-title" className="mt-4 text-2xl font-bold text-slate-950">
          Change Password
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {forced
            ? "You must set a new password before you continue. "
            : ""}
          Changing the password signs out all current sessions, including this session.
        </p>

        <form className="mt-5 space-y-4" onSubmit={submit}>
          {fields.map((field) => (
            <label className="block" key={field.label}>
              <span className="text-sm font-bold text-slate-700">{field.label}</span>
              <div className="relative mt-1.5">
                <input
                  required
                  type={showPasswords ? "text" : "password"}
                  autoComplete={field.autoComplete}
                  value={field.value}
                  onChange={(event) => field.setValue(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-12 outline-none transition focus:border-brand-purple focus:ring-4 focus:ring-brand-purple/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((value) => !value)}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500"
                  aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
                >
                  {showPasswords ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </label>
          ))}

          <div className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
            Use at least 12 characters with uppercase, lowercase, a number, and a
            symbol. The new password must differ from the current one.
          </div>

          <button
            disabled={submitting || toast?.kind === "success"}
            className="w-full rounded-xl bg-blue-700 px-5 py-3 font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Changing password..." : "Change Password"}
          </button>
        </form>
      </section>

      {/* Toast */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-[80] w-[min(92vw,24rem)]"
      >
        {toast && (
          <div
            role={toast.kind === "error" ? "alert" : "status"}
            className={`toast-in pointer-events-auto flex items-start gap-3 rounded-xl border border-l-4 bg-white p-4 shadow-xl ${
              toast.kind === "error" ? "border-red-200 border-l-red-600" : "border-emerald-200 border-l-emerald-600"
            }`}
          >
            {toast.kind === "error" ? (
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            )}
            <p className="flex-1 text-sm font-medium text-slate-800">{toast.text}</p>
            {toast.kind === "error" && (
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
