import "dotenv/config";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

const password = "Admin";

const mongoUri =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27018/macmini_fabric_control_mern";

try {
  await mongoose.connect(mongoUri);

  const database = mongoose.connection.db;

  if (!database) {
    throw new Error("MongoDB database connection is unavailable.");
  }

  const users = database.collection("users");
  const sessions = database.collection("sessions");

  const existingUsers = await users
    .find(
      {},
      {
        projection: {
          _id: 0,
          userId: 1,
          fullName: 1,
          email: 1,
          role: 1,
          status: 1,
          failedLoginAttempts: 1,
          lockedUntil: 1,
          mustChangePassword: 1,
        },
      },
    )
    .sort({
      role: 1,
      email: 1,
    })
    .toArray();

  console.log("");
  console.log("===== USERS BEFORE RESET =====");

  if (existingUsers.length === 0) {
    console.log("No users were found.");
    process.exitCode = 1;
  } else {
    console.table(
      existingUsers.map((user) => ({
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        failedAttempts:
          user.failedLoginAttempts ?? 0,
        lockedUntil:
          user.lockedUntil ?? "",
        mustChangePassword:
          user.mustChangePassword ?? false,
      })),
    );

    const passwordHash = await bcrypt.hash(
      password,
      12,
    );

    const passwordVerified =
      await bcrypt.compare(
        password,
        passwordHash,
      );

    if (!passwordVerified) {
      throw new Error(
        "Generated bcrypt password hash could not be verified.",
      );
    }

    const updatedAt = new Date();

    const updateResult =
      await users.updateMany(
        {},
        {
          $set: {
            passwordHash,
            status: "ACTIVE",
            failedLoginAttempts: 0,
            lockedUntil: null,
            mustChangePassword: false,
            passwordChangedAt: updatedAt,
            updatedAt,
          },
        },
      );

    /*
     * Existing sessions may contain stale user/session state.
     * Removing them forces everyone to sign in again.
     */
    const sessionResult =
      await sessions.deleteMany({});

    const updatedUsers = await users
      .find(
        {},
        {
          projection: {
            _id: 0,
            userId: 1,
            fullName: 1,
            email: 1,
            role: 1,
            status: 1,
            failedLoginAttempts: 1,
            lockedUntil: 1,
            mustChangePassword: 1,
          },
        },
      )
      .sort({
        role: 1,
        email: 1,
      })
      .toArray();

    console.log("");
    console.log("===== RESET RESULT =====");
    console.log(
      `Users matched: ${updateResult.matchedCount}`,
    );
    console.log(
      `Users modified: ${updateResult.modifiedCount}`,
    );
    console.log(
      `Sessions deleted: ${sessionResult.deletedCount}`,
    );

    console.log("");
    console.log("===== USERS AFTER RESET =====");

    console.table(
      updatedUsers.map((user) => ({
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        failedAttempts:
          user.failedLoginAttempts ?? 0,
        lockedUntil:
          user.lockedUntil ?? "",
        mustChangePassword:
          user.mustChangePassword ?? false,
      })),
    );

    console.log("");
    console.log("========================================");
    console.log("ALL USER PASSWORDS RESET");
    console.log("Password: Admin");
    console.log("All accounts: ACTIVE");
    console.log("Login lockouts: CLEARED");
    console.log("Existing sessions: DELETED");
    console.log("========================================");
  }
} catch (error) {
  console.error("");
  console.error(
    "PASSWORD RESET FAILED:",
    error instanceof Error
      ? error.message
      : error,
  );

  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
