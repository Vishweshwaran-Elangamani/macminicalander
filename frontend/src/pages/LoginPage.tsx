import { AuthLayout } from "../components/ui/AuthLayout";
import { useState } from 'react'
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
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
            password: password.trim(),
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
    <AuthLayout
      tagline={['Book.', 'Run.', 'Release.']}
      blurb="One shared platform to book, track and manage Mac Mini VMs for your Practice and Streams, without clashes."
      note="Safe development mode: monitoring, provisioning, enforcement, notifications and automatic deletion are off."
      eyebrow="Secure login"
      title="Welcome back!"
      subtitle="Sign in to MacMiniZ"
    >
      {error && (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      <form className="mt-6 space-y-5" onSubmit={submit}>
        <label className="block">
          <span className="text-sm font-semibold text-brand-navy">Email Address</span>
          <div className="relative mt-2">
            <Mail className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={event => setEmail(event.target.value.replace(/\s/g, ''))}
              onBlur={() => setEmail(value => value.trim())}
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-12 pr-4 outline-none"
              placeholder="you@company.com"
            />
          </div>
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-brand-navy">Password</span>
          <div className="relative mt-2">
            <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              required
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={event => setPassword(event.target.value.replace(/^\s+/, ''))}
              onBlur={() => setPassword(value => value.trim())}
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-12 pr-12 outline-none"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(value => !value)}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </label>

        <button
          disabled={submitting}
          className="w-full rounded-xl bg-blue-700 px-5 py-3.5 font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>

        <p className="text-center text-sm text-slate-500">
          Forgot Password will be included in the next authentication step.
        </p>
      </form>
    </AuthLayout>
  )
}
