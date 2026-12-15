import { createServer } from "node:http";
import { Server as SocketServer } from "socket.io";
import { app } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { environment } from "./config/environment.js";
import { startConflictEscalationScheduler } from "./services/conflict-escalation.service.js";
import { startVmBookingScheduler } from "./services/vm-booking-scheduler.service.js";

async function start(): Promise<void> {
  await connectDatabase();
  startConflictEscalationScheduler();
  startVmBookingScheduler();

  const server = createServer(app);

  const io = new SocketServer(server, {
    cors: {
      origin: environment.FRONTEND_ORIGIN,
      credentials: true,
    },
  });

  io.on("connection", socket => {
    console.log("Socket connected:", socket.id);

    socket.on("disconnect", () => {
      console.log(
        "Socket disconnected:",
        socket.id,
      );
    });
  });

  server.listen(
    environment.PORT,
    environment.HOST,
    () => {
      console.log(
        `Express running on http://${environment.HOST}:${environment.PORT}`,
      );
    },
  );
}

start().catch(error => {
  console.error(
    "MERN backend startup failed:",
    error,
  );

  process.exitCode = 1;
});
