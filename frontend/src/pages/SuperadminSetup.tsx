import { AuthLayout } from "../components/ui/AuthLayout";
import { useState } from 'react'
import {
  Eye,
  EyeOff,
  LockKeyhole,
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
    <AuthLayout
      tagline={['Set', 'up.', 'Start.']}
      blurb="Create the first Superadmin account to start managing Admins, email settings, system controls and audit activity."
      note="Safe setup: this does not run Terraform, Multipass, monitoring, enforcement or automatic deletion."
      eyebrow="First-time setup"
      title="Create Superadmin"
      subtitle="The Superadmin manages Admin accounts, SMTP settings, system controls and Admin audit activity."
    >
            {error && (
<div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {error}
</div>
            )}
 
            <form
              className="mt-6 space-y-5"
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
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none"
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
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none"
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
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-12 outline-none transition focus:border-brand-purple focus:ring-4 focus:ring-brand-purple-100"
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
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none"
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
    </AuthLayout>
  )
}
