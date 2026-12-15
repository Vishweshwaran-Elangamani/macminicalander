import { SidebarMiniCalendar } from "../admin/SidebarMiniCalendar";
import { ConsoleFrame, SidebarFooter, navButtonClass } from "./ConsoleFrame";
import {
  Activity,
  CalendarDays,
  Clock3,
  Layers3,
  LayoutDashboard,
  Server,
  UserRound,
  Users,
} from 'lucide-react'
import { Fragment } from 'react'
import {
  ConflictBanner,
  ConflictBell,
  useConflictNotifications,
} from '../ui/ConflictNotifications'

import type { AuthUser } from '../../types/auth'

export type AdminPage =
  | 'dashboard'
  | 'practices'
  | 'users'
  | 'projects'
  | 'fabrics'
  | 'templates'
  | 'calendar'
  | 'bookings'
  | 'conflicts'
  | 'calendar-configuration'
  | 'vm-creation'
  | 'vm-inventory'
  | 'logs'
  | 'profile'

type AdminShellProps = {
  user: AuthUser
  activePage: AdminPage
  title: string
  description: string
  children: React.ReactNode
  onNavigate: (page: AdminPage) => void
  onLogout: () => Promise<void>
}


const sectionOf: Record<string, string> = {
  dashboard: 'Overview',
  practices: 'Organization',
  users: 'Organization',
  fabrics: 'Organization',
  templates: 'Organization',
  calendar: 'Calendar',
  'calendar-configuration': 'Calendar',
  bookings: 'Calendar',
  conflicts: 'Calendar',
  'vm-creation': 'Operations',
  'vm-inventory': 'Operations',
  logs: 'Operations',
  profile: 'Account',
}

const navigation = [
  {
    id: 'dashboard' as const,
    label: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'practices' as const,
    label: 'Practices',
    icon: Layers3,
  },
  {
    id: 'users' as const,
    label: 'Users',
    icon: Users,
  },
  {
    id: 'fabrics' as const,
    label: 'Streams',
    icon: Server,
  },
  {
    id: 'templates' as const,
    label: 'Approved VMs',
    icon: Server,
  },
  {
    id: 'calendar' as const,
    label: 'Common Calendar',
    icon: CalendarDays,
  },
  {
    id: 'calendar-configuration' as const,
    label: 'Calendar Configuration',
    icon: Clock3,
  },
  {
    id: 'bookings' as const,
    label: 'Bookings',
    icon: CalendarDays,
  },
  {
    id: 'conflicts' as const,
    label: 'Conflict Requests',
    icon: Clock3,
  },
  {
    id: 'vm-creation' as const,
    label: 'VM Creation',
    icon: Activity,
  },
  {
    id: 'vm-inventory' as const,
    label: 'VM Inventory',
    icon: Server,
  },
  {
    id: 'logs' as const,
    label: 'Operational Logs',
    icon: Activity,
  },
  {
    id: 'profile' as const,
    label: 'Profile',
    icon: UserRound,
  },
]

export function AdminShell({
  user,
  activePage,
  title,
  description,
  children,
  onNavigate,
  onLogout,
}: AdminShellProps) {
  const { notices, pending, markRead } = useConflictNotifications(user.userId, true)

  return (
    <ConsoleFrame
      root="Admin"
      showHeading={activePage !== "calendar" && activePage !== "dashboard"}
      title={title}
      description={description}
      headerRight={
        <div className="flex items-center gap-3">
          <ConflictBell
            notices={notices}
            onOpen={() => onNavigate('conflicts')}
            onMarkRead={markRead}
          />
          <span className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">
            CONTROLLER OFF
          </span>
        </div>
      }
      sidebar={(close, collapsed) => (
        <div className="flex h-full flex-col">
          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
            {navigation.map((item, index) => {
              const Icon = item.icon
              const section = sectionOf[item.id]
              const showSection =
                index === 0 ||
                sectionOf[navigation[index - 1].id] !== section

              return (
                <Fragment key={item.id}>
                  {showSection && !collapsed && (
                    <p
                      className={[
                        'px-3 pb-1 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-white/50',
                        index === 0 ? 'pt-0' : 'pt-4',
                      ].join(' ')}
                    >
                      {section}
                    </p>
                  )}

                  <button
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

                  {item.id === 'calendar' && activePage === 'calendar' && !collapsed && (
                    <SidebarMiniCalendar />
                  )}
                </Fragment>
              )
            })}
          </nav>

          <SidebarFooter
            fullName={user.fullName}
            email={user.email}
            roleLabel="ADMIN"
            collapsed={collapsed}
            onLogout={onLogout}
          />
        </div>
      )}
    >
      {activePage !== 'conflicts' && (
        <ConflictBanner admin pending={pending} onOpen={() => onNavigate('conflicts')} />
      )}
      {children}
    </ConsoleFrame>
  )
}
