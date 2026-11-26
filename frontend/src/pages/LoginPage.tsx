import { useState } from 'react'
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react'

import type { AuthUser } from '../types/auth'

type LoginPageProps = {
  onLogin: (user: AuthUser) => void
}

type LoginResponse = {
  message?: string
  detail?: string | Array<{
    msg?: string
  }>
  user?: AuthUser
}

export function LoginPage({
  onLogin,
}: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [showPassword, setShowPassword] =
    useState(false)

  const [submitting, setSubmitting] =
    useState(false)

  const [error, setError] = useState('')

  async function submit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    setSubmitting(true)
    setError('')

    try {
      const response = await fetch(
        '/api/auth/login',
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        },
      )

      const responseBody =
        await response.text()

      let data: LoginResponse

      try {
        data = responseBody
          ? JSON.parse(
              responseBody,
            ) as LoginResponse
          : {}
      } catch {
        data = {
          detail:
            responseBody.trim()
            || `Login failed with HTTP ${response.status}`,
        }
      }

      if (!response.ok || !data.user) {
        if (Array.isArray(data.detail)) {
          throw new Error(
            data.detail
              .map(item => item.msg || '')
              .filter(Boolean)
              .join(' '),
          )
        }

        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : 'Invalid email or password.',
        )
      }

      setPassword('')
      onLogin(data.user)

    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to log in.',
      )

    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-8 sm:px-6">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl overflow-hidden rounded-3xl border border-slate-800 bg-white shadow-2xl lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden bg-gradient-to-br from-blue-700 via-blue-800 to-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
              <ShieldCheck className="h-8 w-8" />
            </div>

            <p className="mt-8 text-sm font-bold uppercase tracking-[0.2em] text-blue-200">
              Shared Mac Mini Platform
            </p>

            <h1 className="mt-3 text-4xl font-bold leading-tight">
              Mac Mini
              <br />
              Fabric Control
            </h1>

            <p className="mt-5 max-w-md leading-7 text-blue-100">
              Secure access for Superadmins, Admins,
              and Practice users.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <p className="text-sm font-bold text-emerald-300">
              SAFE DEVELOPMENT MODE
            </p>

            <p className="mt-2 text-sm leading-6 text-blue-100">
              Monitoring, provisioning, enforcement,
              notifications, and automatic deletion
              remain disabled.
            </p>
          </div>
        </section>

        <section className="flex items-center p-6 sm:p-10 lg:p-12">
          <div className="w-full">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 lg:hidden">
              <ShieldCheck className="h-7 w-7" />
            </div>

            <p className="mt-5 text-sm font-bold uppercase tracking-[0.18em] text-blue-700">
              Secure login
            </p>

            <h2 className="mt-2 text-3xl font-bold text-slate-950">
              Welcome back
            </h2>

            <p className="mt-3 leading-7 text-slate-600">
              Sign in using the Fabric Control account
              email and password.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            <form
              className="mt-7 space-y-5"
              onSubmit={submit}
            >
              <label className="block">
                <span className="text-sm font-bold text-slate-700">
                  Email
                </span>

                <div className="relative mt-2">
                  <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={event =>
                      setEmail(event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 py-3 pl-12 pr-4 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                    placeholder="name@company.com"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-sm font-bold text-slate-700">
                  Password
                </span>

                <div className="relative mt-2">
                  <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />

                  <input
                    required
                    type={
                      showPassword
                        ? 'text'
                        : 'password'
                    }
                    autoComplete="current-password"
                    value={password}
                    onChange={event =>
                      setPassword(event.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 py-3 pl-12 pr-12 outline-none transition focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
                    placeholder="Enter password"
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

              <button
                disabled={submitting}
                className="w-full rounded-xl bg-blue-700 px-5 py-3 font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? 'Signing in...'
                  : 'Sign in'
                }
              </button>

              <p className="text-center text-sm text-slate-500">
                Forgot Password will be included in the
                next authentication step.
              </p>
            </form>
          </div>
        </section>
      </div>
    </div>
  )
}
