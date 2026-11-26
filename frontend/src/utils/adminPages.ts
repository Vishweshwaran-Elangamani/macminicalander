import type {
  AdminPage,
} from '../components/layout/AdminShell'

export type AdminResourcePage =
  | 'practices'
  | 'users'
  | 'projects'
  | 'fabrics'
  | 'templates'

const adminResourcePages:
  readonly AdminResourcePage[] = [
    'practices',
    'users',
    'projects',
    'fabrics',
    'templates',
  ]

export function isAdminResourcePage(
  page: AdminPage,
): page is AdminResourcePage {
  return (
    adminResourcePages as readonly AdminPage[]
  ).includes(page)
}
