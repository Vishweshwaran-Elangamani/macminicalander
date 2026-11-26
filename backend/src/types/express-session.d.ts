import "express-session";

declare module "express-session" {
  interface SessionData {
    userId?: string;

    role?:
      | "SUPERADMIN"
      | "ADMIN"
      | "USER";

    email?: string;
  }
}
