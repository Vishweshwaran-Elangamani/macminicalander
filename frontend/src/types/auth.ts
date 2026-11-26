export type AuthUser = {
  userId: string
  email: string
  fullName: string
  role: 'SUPERADMIN' | 'ADMIN' | 'USER'
  practice: string
  mustChangePassword: boolean
}

export type SessionResponse = {
  authenticated: boolean
  user: AuthUser | null
}
