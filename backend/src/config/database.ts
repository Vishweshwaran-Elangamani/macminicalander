import mongoose from "mongoose";
import { environment } from "./environment.js";

export async function connectDatabase(): Promise<void> {
  mongoose.set("strictQuery", true);

  await mongoose.connect(environment.MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 20,
    minPoolSize: 1,
  });

  console.log(
    "MongoDB connected:",
    `${mongoose.connection.host}:${mongoose.connection.port}/${mongoose.connection.name}`,
  );
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
