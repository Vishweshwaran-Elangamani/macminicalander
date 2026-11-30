import { useState } from 'react'
import {
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react'

type SetupProps = {
  onComplete: () => void
}

type ApiError = {
  detail?: string | string[]
}

export function SuperadminSetup({
  onComplete,
}: SetupProps) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] =
    useState('')

  const [showPassword, setShowPassword] =
    useState(false)

  const [submitting, setSubmitting] =
    useState(false)

  const [error, setError] = useState('')

  async function submit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const response = await fetch(
        '/api/setup/superadmin',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            full_name: fullName.trim(),
            email: email.trim(),
            password,
            confirm_password: confirmPassword,
          }),
        },
      )

      const data = await response.json()

      if (!response.ok) {
        const apiError = data as ApiError

        if (Array.isArray(apiError.detail)) {
          throw new Error(
            apiError.detail.join(' '),
          )
        }

        throw new Error(
          apiError.detail ||
            'Unable to create Superadmin.',
        )
      }

      onComplete()

    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to complete setup.',
      )

    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 px-5 py-10">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl overflow-hidden rounded-3xl border border-slate-800 bg-white shadow-2xl lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden bg-gradient-to-br from-blue-700 via-blue-800 to-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
              <ShieldCheck className="h-8 w-8" />
            </div>

            <h1 className="mt-8 text-4xl font-bold leading-tight">
              Mac Mini
              <br />
              Fabric Control
            </h1>

            <p className="mt-5 max-w-md leading-7 text-blue-100">
              Create the first Superadmin account for
              the isolated Fabric Control application.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <p className="text-sm font-bold text-emerald-300">
              SAFE SETUP
            </p>

            <p className="mt-2 text-sm leading-6 text-blue-100">
              This setup does not run Terraform,
              Multipass, monitoring, enforcement, or
              automatic deletion.
            </p>
          </div>
        </section>

        <section className="flex items-center p-6 sm:p-10 lg:p-12">
          <div className="w-full">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 lg:hidden">
              <ShieldCheck className="h-7 w-7" />
            </div>

            <p className="mt-5 text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              First-time setup
            </p>

            <h2 className="mt-2 text-3xl font-bold text-slate-950">
              Create Superadmin
            </h2>

            <p className="mt-3 leading-7 text-slate-600">
              The Superadmin manages Admin accounts,
              SMTP settings, system controls, and
              Admin audit activity.
            </p>

            {error && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {error}
              </div>
            )}

            <form
              className="mt-7 space-y-5"
              onSubmit={submit}
            >
              <label className="block">
                <span className="text-sm font-bold text-slate-700">
                  Full name
                </span>

                <input
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={event =>
                    setFullName(event.target.value)
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  placeholder="Enter full name"
                />
              </label>

              <label className="block">
                <span className="text-sm font-bold text-slate-700">
                  Email
                </span>

                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={event =>
                    setEmail(event.target.value)
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  placeholder="name@company.com"
                />
              </label>

              <label className="block">
                <span className="text-sm font-bold text-slate-700">
                  Password
                </span>

                <div className="relative mt-2">
                  <input
                    required
                    type={
                      showPassword
                        ? 'text'
                        : 'password'
                    }
                    autoComplete="new-password"
                    value={password}
                    onChange={event =>
                      setPassword(event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-12 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                    placeholder="Minimum 12 characters"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(value => !value)
                    }
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500"
                    aria-label={
                      showPassword
                        ? 'Hide password'
                        : 'Show password'
                    }
                  >
                    {showPassword
                      ? <EyeOff className="h-5 w-5" />
                      : <Eye className="h-5 w-5" />
                    }
                  </button>
                </div>
              </label>

              <label className="block">
                <span className="text-sm font-bold text-slate-700">
                  Confirm password
                </span>

                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={event =>
                    setConfirmPassword(
                      event.target.value,
                    )
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                  placeholder="Re-enter password"
                />
              </label>

              <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                Use at least 12 characters with uppercase,
                lowercase, number, and symbol.
              </div>

              <button
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LockKeyhole className="h-5 w-5" />

                {submitting
                  ? 'Creating Superadmin...'
                  : 'Create Superadmin'
                }
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  )
}
