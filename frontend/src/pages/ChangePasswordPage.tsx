import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, LockKeyhole } from "lucide-react";

type ChangePasswordPageProps = {
  onCancel: () => void;
  onPasswordChanged: () => void;
};

type ApiResponse = {
  message?: string;
  detail?: string | string[];
};

export function ChangePasswordPage({
  onCancel,
  onPasswordChanged,
}: ChangePasswordPageProps) {
  const [currentPassword, setCurrentPassword] = useState("");

  const [newPassword, setNewPassword] = useState("");

  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPasswords, setShowPasswords] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });

      const data = (await response.json()) as ApiResponse;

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

      onPasswordChanged();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to change password.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 px-5 py-8">
      <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <button
          onClick={onCancel}
          className="flex items-center gap-2 text-sm font-bold text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </button>

        <div className="mt-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
          <LockKeyhole className="h-7 w-7" />
        </div>

        <h1 className="mt-5 text-3xl font-bold text-slate-950">
          Change Password
        </h1>

        <p className="mt-3 leading-7 text-slate-600">
          Changing the password signs out all current sessions, including this
          session.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <form className="mt-7 space-y-5" onSubmit={submit}>
          {[
            {
              label: "Current password",
              value: currentPassword,
              setValue: setCurrentPassword,
              autoComplete: "current-password",
            },
            {
              label: "New password",
              value: newPassword,
              setValue: setNewPassword,
              autoComplete: "new-password",
            },
            {
              label: "Confirm new password",
              value: confirmPassword,
              setValue: setConfirmPassword,
              autoComplete: "new-password",
            },
          ].map((field) => (
            <label className="block" key={field.label}>
              <span className="text-sm font-bold text-slate-700">
                {field.label}
              </span>

              <div className="relative mt-2">
                <input
                  required
                  type={showPasswords ? "text" : "password"}
                  autoComplete={field.autoComplete}
                  value={field.value}
                  onChange={(event) => field.setValue(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-12 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                />

                <button
                  type="button"
                  onClick={() => setShowPasswords((value) => !value)}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500"
                  aria-label={
                    showPasswords ? "Hide passwords" : "Show passwords"
                  }
                >
                  {showPasswords ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </label>
          ))}

          <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
            Use at least 12 characters with uppercase, lowercase, a number, and
            a symbol. The new password must differ from the current one.
          </div>

          <button
            disabled={submitting}
            className="w-full rounded-xl bg-blue-700 px-5 py-3 font-bold text-white transition hover:bg-blue-800 disabled:opacity-60"
          >
            {submitting ? "Changing password..." : "Change Password"}
          </button>
        </form>
      </section>
    </div>
  );
}
