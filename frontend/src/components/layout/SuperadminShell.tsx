import {
  Activity,
  Bell,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  ServerCog,
  ShieldCheck,
  UserCog,
  UserRound,
  X,
} from 'lucide-react'
import { useState } from 'react'

import type { AuthUser } from '../../types/auth'

export type SuperadminPage =
  | 'dashboard'
  | 'admins'
  | 'email'
  | 'system-control'
  | 'audit'
  | 'errors'
  | 'profile'

type SuperadminShellProps = {
  user: AuthUser
  activePage: SuperadminPage
  title: string
  description: string
  children: React.ReactNode
  onNavigate: (page: SuperadminPage) => void
  onLogout: () => Promise<void>
}

const navigation = [
  {
    id: 'dashboard' as const,
    label: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'admins' as const,
    label: 'Admin Management',
    icon: UserCog,
  },
  {
    id: 'email' as const,
    label: 'Email Configuration',
    icon: Mail,
  },
  {
    id: 'system-control' as const,
    label: 'System Control',
    icon: ServerCog,
  },
  {
    id: 'audit' as const,
    label: 'Admin Audit Logs',
    icon: Activity,
  },
  {
    id: 'errors' as const,
    label: 'System Errors',
    icon: Bell,
  },
  {
    id: 'profile' as const,
    label: 'Profile',
    icon: UserRound,
  },
]

export function SuperadminShell({
  user,
  activePage,
  title,
  description,
  children,
  onNavigate,
  onLogout,
}: SuperadminShellProps) {
  const [mobileOpen, setMobileOpen] =
    useState(false)

  function navigate(page: SuperadminPage) {
    onNavigate(page)
    setMobileOpen(false)
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-slate-950 text-white">
      <div className="border-b border-slate-800 px-5 py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600">
            <ShieldCheck className="h-6 w-6" />
          </div>

          <div>
            <p className="text-sm font-bold">
              Fabric Control
            </p>

            <p className="mt-0.5 text-xs text-slate-400">
              Mac Mini Platform
            </p>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {navigation.map(item => {
          const Icon = item.icon
          const selected =
            activePage === item.id

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={[
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition',
                selected
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white',
              ].join(' ')}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {item.label}
            </button>
          )
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-xl bg-slate-900 p-3">
          <p className="truncate text-sm font-bold">
            {user.fullName}
          </p>

          <p className="mt-1 truncate text-xs text-slate-400">
            {user.email}
          </p>

          <p className="mt-2 text-xs font-bold text-blue-300">
            SUPERADMIN
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-bold text-slate-200 transition hover:bg-slate-900"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-100">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 lg:block">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-slate-950/60"
          />

          <aside className="relative h-full w-72 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg p-2 text-slate-300 hover:bg-slate-800"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>

            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-72">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
                <span>Superadmin</span>
                <ChevronRight className="h-4 w-4" />
                <span className="font-semibold text-slate-800">
                  {title}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800 sm:inline-flex">
                CONTROLLER OFF
              </span>

              <button
                type="button"
                onClick={() => navigate('profile')}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-800"
                aria-label="Open profile"
              >
                {user.fullName
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map(part => part[0])
                  .join('')
                  .toUpperCase()}
              </button>
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-slate-950 sm:text-3xl">
                {title}
              </h1>

              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
                {description}
              </p>
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
