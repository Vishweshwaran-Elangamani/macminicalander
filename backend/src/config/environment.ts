import "dotenv/config";
import { z } from "zod";

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  HOST: z.string().default("127.0.0.1"),

  PORT: z.coerce
    .number()
    .int()
    .positive()
    .default(29090),

  FRONTEND_ORIGIN: z
    .string()
    .url()
    .default("http://192.168.17.124:5273"),

  MONGODB_URI: z
    .string()
    .min(1)
    .default(
      "mongodb://127.0.0.1:27018/" +
        "macmini_fabric_control_mern",
    ),

  SESSION_SECRET: z
    .string()
    .min(32),

  COOKIE_SECURE: z
    .string()
    .default("false")
    .transform(value => value === "true"),

  CONFLICT_MINIMUM_SLA_PERCENTAGE: z.coerce
    .number()
    .min(0.1)
    .max(100)
    .default(1),

  CONFLICT_MINIMUM_RESPONSE_MINUTES: z.coerce
    .number()
    .int()
    .min(1)
    .max(1440)
    .default(5),
});

export const environment =
  environmentSchema.parse(process.env);
