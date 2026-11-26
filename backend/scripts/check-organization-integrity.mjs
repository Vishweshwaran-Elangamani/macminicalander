import "dotenv/config";
import mongoose from "mongoose";

await mongoose.connect(
  process.env.MONGODB_URI,
);

const database =
  mongoose.connection.db;

if (!database) {
  throw new Error(
    "MongoDB database is unavailable.",
  );
}

const practices =
  await database
    .collection("practices")
    .find({
      status: "ACTIVE",
    })
    .toArray();

const streams =
  await database
    .collection("streams")
    .find({
      status: "ACTIVE",
    })
    .toArray();

const practiceIds =
  new Set(
    practices.map(
      item =>
        String(item.practiceId),
    ),
  );

const invalidStreams =
  streams.filter(
    stream =>
      !stream.practiceId ||
      !practiceIds.has(
        String(
          stream.practiceId,
        ),
      ),
  );

console.log(
  `Active Practices: ${practices.length}`,
);

console.log(
  `Active Streams: ${streams.length}`,
);

console.log(
  `Invalid Streams: ${invalidStreams.length}`,
);

if (invalidStreams.length > 0) {
  console.table(
    invalidStreams.map(
      stream => ({
        streamId:
          stream.streamId,
        name:
          stream.name,
        practiceId:
          stream.practiceId ??
          null,
        projectId:
          stream.projectId ??
          null,
      }),
    ),
  );

  process.exitCode = 1;
} else {
  console.log(
    "All active Streams have a valid active Practice.",
  );
}

await mongoose.disconnect();
