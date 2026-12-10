import { Router } from "express";

import {
  requireAuthenticatedUser,
  requireSuperadmin,
} from "../middleware/authentication.js";

import {
  createAdmin,
  deleteAdmin,
  getAdmin,
  listAdmins,
  resetAdminPassword,
  updateAdmin,
} from "../controllers/admin-management.controller.js";

export const adminManagementRouter = Router();

adminManagementRouter.use(requireAuthenticatedUser, requireSuperadmin);

adminManagementRouter.get("/", listAdmins);

adminManagementRouter.post("/", createAdmin);

adminManagementRouter.get("/:userId", getAdmin);

adminManagementRouter.put("/:userId", updateAdmin);

adminManagementRouter.patch("/:userId", updateAdmin);

adminManagementRouter.delete("/:userId", deleteAdmin);

adminManagementRouter.post("/:userId/reset-password", resetAdminPassword);
