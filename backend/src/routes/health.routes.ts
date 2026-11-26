import { Router } from "express";
import mongoose from "mongoose";

export const healthRouter = Router();

healthRouter.get(
  "/health",
  (_request, response) => {
    const databaseReady =
      mongoose.connection.readyState === 1;

    response.status(
      databaseReady ? 200 : 503,
    ).json({
      status: databaseReady
        ? "HEALTHY"
        : "DEGRADED",

      application:
        "Mac Mini Fabric Control MERN",

      backend:
        "Node.js + Express + TypeScript",

      database: "MongoDB",
      databaseReady,
      timestamp: new Date().toISOString(),
    });
  },
);
