import {
  Activity,
  Bell,
  LogOut,
  Mail,
  ShieldCheck,
  UserCog,
} from 'lucide-react'

import type { AuthUser } from '../types/auth'

type DashboardProps = {
  user: AuthUser
  onLogout: () => Promise<void>
  onChangePassword: () => void
  onEmailConfiguration: () => void
}

export function SuperadminDashboard({
  user,
  onLogout,
  onChangePassword,
  onEmailConfiguration,
}: DashboardProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-300">
              Mac Mini Fabric Control
            </p>

            <h1 className="mt-1 text-xl font-bold">
              Superadmin Dashboard
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onChangePassword}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-bold transition hover:bg-slate-800"
            >
              Change Password
            </button>

            <button
              onClick={onLogout}
              className="flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2 text-sm font-bold transition hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-7">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-blue-700">
            Signed in as Superadmin
          </p>

          <h2 className="mt-2 text-3xl font-bold text-slate-950">
            {user.fullName}
          </h2>

          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-800">
              {user.email}
            </span>

            <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold text-slate-700">
              Practice: {user.practice}
            </span>
          </div>
        </section>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: 'Admin Management',
              description:
                'Create, disable, reactivate, and audit Admin accounts.',
              icon: UserCog,
            },
            {
              title: 'Email Configuration',
              description:
                'Configure SMTP sender details and test delivery.',
              icon: Mail,
              action: onEmailConfiguration,
              status: 'Configure',
            },
            {
              title: 'System Controls',
              description:
                'Control monitoring, provisioning, and enforcement.',
              icon: ShieldCheck,
            },
            {
              title: 'Admin Audit Logs',
              description:
                'View every create, edit, disable, and delete action.',
              icon: Activity,
            },
            {
              title: 'System Errors',
              description:
                'Review API, scheduler, email, and controller failures.',
              icon: Bell,
            },
          ].map(item => {
            const Icon = item.icon

            return (
              <article
                key={item.title}
                onClick={item.action}
                className={[
                  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm',
                  item.action
                    ? 'cursor-pointer transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md'
                    : '',
                ].join(' ')}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <Icon className="h-6 w-6" />
                </div>

                <h3 className="mt-4 text-lg font-bold text-slate-950">
                  {item.title}
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {item.description}
                </p>

                <span className="mt-5 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                  {'status' in item
                    ? item.status
                    : 'Coming next'
                  }
                </span>
              </article>
            )
          })}
        </div>

        <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <h2 className="font-bold">
            VM controls remain disabled
          </h2>

          <p className="mt-2 text-sm leading-6">
            This authentication phase cannot run
            Terraform, Multipass, monitoring,
            enforcement, or automatic deletion.
          </p>
        </section>
      </main>
    </div>
  )
}
