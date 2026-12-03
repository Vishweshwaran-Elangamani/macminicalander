import { ConsoleFrame, SidebarFooter, initialsOf, navButtonClass } from "./ConsoleFrame";
import {
  Activity,
  Bell,
  LayoutDashboard,
  Mail,
  ServerCog,
  UserCog,
  UserRound,
} from 'lucide-react'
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
  return (
    <ConsoleFrame
      root="Superadmin"
      title={title}
      description={description}
      headerRight={
        <>
          <span className="hidden rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800 sm:inline-flex">
            CONTROLLER OFF
          </span>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 font-bold text-white hover:bg-white/25"
            aria-label="Open profile"
          >
            {initialsOf(user.fullName)}
          </button>
        </>
      }
      sidebar={(close, collapsed) => (
        <div className="flex h-full flex-col">
          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
            {navigation.map(item => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id)
                    close()
                  }}
                  title={collapsed ? item.label : undefined}
                  aria-label={item.label}
                  className={navButtonClass(activePage === item.id, collapsed)}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {!collapsed && item.label}
                </button>
              )
            })}
          </nav>

          <SidebarFooter
            fullName={user.fullName}
            email={user.email}
            roleLabel="SUPERADMIN"
            collapsed={collapsed}
            onLogout={onLogout}
          />
        </div>
      )}
    >
      {children}
    </ConsoleFrame>
  )
}
