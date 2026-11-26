const baseUrl =
  "http://127.0.0.1:29090";

const adminEmail =
  process.env.MERN_ADMIN_EMAIL;

const adminPassword =
  process.env.MERN_ADMIN_PASSWORD;

const userEmail =
  process.env.MERN_TEST_USER_EMAIL ??
  "mern.user@fabric.local";

const userName =
  process.env.MERN_TEST_USER_NAME ??
  "MERN Test User";

if (
  !adminEmail ||
  !adminPassword
) {
  console.error(
    "Admin credentials are required.",
  );

  process.exit(1);
}

async function request(
  route,
  options = {},
) {
  const response = await fetch(
    `${baseUrl}${route}`,
    options,
  );

  let body = null;

  try {
    body = await response.json();
  } catch {
    body = null;
  }

  return {
    response,
    body,
  };
}

console.log(
  "===== ADMIN LOGIN =====",
);

const adminLogin = await request(
  "/api/auth/login",
  {
    method: "POST",

    headers: {
      "content-type":
        "application/json",
    },

    body: JSON.stringify({
      email: adminEmail,
      password: adminPassword,
    }),
  },
);

if (!adminLogin.response.ok) {
  console.error(
    "Admin login failed:",
    adminLogin.response.status,
    adminLogin.body,
  );

  process.exit(1);
}

if (
  adminLogin.body?.user?.role !==
  "ADMIN"
) {
  console.error(
    "Supplied account is not ADMIN:",
    adminLogin.body?.user?.role,
  );

  process.exit(1);
}

const adminCookieHeader =
  adminLogin.response.headers.get(
    "set-cookie",
  );

if (!adminCookieHeader) {
  console.error(
    "Admin session cookie was not returned.",
  );

  process.exit(1);
}

const adminCookie =
  adminCookieHeader.split(";")[0];

console.log(
  "Admin login passed:",
  adminLogin.body.user.email,
);

console.log(
  "\n===== ASSIGNMENT OPTIONS =====",
);

const optionsResult = await request(
  "/api/admin/completion/assignment-options",
  {
    headers: {
      cookie: adminCookie,
      accept: "application/json",
    },
  },
);

if (!optionsResult.response.ok) {
  console.error(
    "Assignment options failed:",
    optionsResult.response.status,
    optionsResult.body,
  );

  process.exit(1);
}

const practices =
  Array.isArray(
    optionsResult.body?.practices,
  )
    ? optionsResult.body.practices
    : [];

const streams =
  Array.isArray(
    optionsResult.body?.streams,
  )
    ? optionsResult.body.streams
    : [];

if (practices.length === 0) {
  console.error(
    "No active Practice exists.",
  );

  process.exit(1);
}

if (streams.length === 0) {
  console.error(
    "No active Stream exists.",
  );

  process.exit(1);
}

const firstPractice =
  practices[0];

const compatibleStream =
  streams.find(
    stream =>
      (
        stream.practiceId ??
        stream.practice_id
      ) ===
      (
        firstPractice.practiceId ??
        firstPractice.practice_id
      ),
  ) ?? streams[0];

const practiceId =
  firstPractice.practiceId ??
  firstPractice.practice_id;

const streamId =
  compatibleStream.streamId ??
  compatibleStream.fabricId ??
  compatibleStream.fabric_id;

if (!practiceId || !streamId) {
  console.error(
    "Practice or Stream ID is missing:",
    {
      firstPractice,
      compatibleStream,
    },
  );

  process.exit(1);
}

console.log({
  practiceId,
  practiceName:
    firstPractice.name,

  streamId,
  streamName:
    compatibleStream.name,
});

console.log(
  "\n===== FIND EXISTING USER =====",
);

const usersResult = await request(
  "/api/admin/users",
  {
    headers: {
      cookie: adminCookie,
      accept: "application/json",
    },
  },
);

if (!usersResult.response.ok) {
  console.error(
    "User list failed:",
    usersResult.response.status,
    usersResult.body,
  );

  process.exit(1);
}

const existingUsers =
  Array.isArray(
    usersResult.body?.users,
  )
    ? usersResult.body.users
    : [];

let testUser =
  existingUsers.find(
    user =>
      String(
        user.email,
      ).toLowerCase() ===
      userEmail.toLowerCase(),
  );

let temporaryPassword = null;

if (!testUser) {
  console.log(
    "No test User exists. Creating one.",
  );

  const createResult = await request(
    "/api/admin/users",
    {
      method: "POST",

      headers: {
        cookie: adminCookie,
        "content-type":
          "application/json",
      },

      body: JSON.stringify({
        fullName: userName,
        full_name: userName,
        email: userEmail,

        practiceIds: [
          practiceId,
        ],

        practice_ids: [
          practiceId,
        ],

        streamIds: [
          streamId,
        ],

        stream_ids: [
          streamId,
        ],
      }),
    },
  );

  console.log(
    "Create status:",
    createResult.response.status,
  );

  console.log(
    "Create response:",
    createResult.body,
  );

  if (!createResult.response.ok) {
    process.exit(1);
  }

  testUser =
    createResult.body?.user;

  temporaryPassword =
    createResult.body
      ?.temporaryPassword ??
    createResult.body
      ?.temporary_password;
} else {
  console.log(
    "Test User already exists:",
    testUser,
  );

  console.log(
    "Resetting password and assignments.",
  );

  const updateResult = await request(
    `/api/admin/users/${testUser.userId}`,
    {
      method: "PUT",

      headers: {
        cookie: adminCookie,
        "content-type":
          "application/json",
      },

      body: JSON.stringify({
        fullName:
          testUser.fullName ??
          userName,

        full_name:
          testUser.fullName ??
          userName,

        email: userEmail,

        practiceIds: [
          practiceId,
        ],

        practice_ids: [
          practiceId,
        ],

        streamIds: [
          streamId,
        ],

        stream_ids: [
          streamId,
        ],
      }),
    },
  );

  if (!updateResult.response.ok) {
    console.error(
      "User assignment update failed:",
      updateResult.response.status,
      updateResult.body,
    );

    process.exit(1);
  }

  const resetResult = await request(
    `/api/admin/users/${testUser.userId}/reset-password`,
    {
      method: "POST",

      headers: {
        cookie: adminCookie,
        "content-type":
          "application/json",
      },

      body: JSON.stringify({
        reason:
          "End-to-end MERN User validation",
      }),
    },
  );

  if (!resetResult.response.ok) {
    console.error(
      "Password reset failed:",
      resetResult.response.status,
      resetResult.body,
    );

    process.exit(1);
  }

  temporaryPassword =
    resetResult.body
      ?.temporaryPassword ??
    resetResult.body
      ?.temporary_password;
}

if (
  !testUser?.userId ||
  !temporaryPassword
) {
  console.error(
    "User or temporary password is missing:",
    {
      testUser,
      temporaryPassword:
        Boolean(temporaryPassword),
    },
  );

  process.exit(1);
}

console.log(
  "\n===== CREATED USER =====",
);

console.log({
  userId: testUser.userId,
  email: userEmail,
  temporaryPassword,
  practiceId,
  streamId,
});

console.log(
  "\n===== USER LOGIN =====",
);

const userLogin = await request(
  "/api/auth/login",
  {
    method: "POST",

    headers: {
      "content-type":
        "application/json",
    },

    body: JSON.stringify({
      email: userEmail,
      password:
        temporaryPassword,
    }),
  },
);

console.log(
  "User login status:",
  userLogin.response.status,
);

console.log(
  "User login response:",
  userLogin.body,
);

if (!userLogin.response.ok) {
  process.exit(1);
}

if (
  userLogin.body?.user?.role !==
  "USER"
) {
  console.error(
    "Created account does not have USER role.",
  );

  process.exit(1);
}

const userCookieHeader =
  userLogin.response.headers.get(
    "set-cookie",
  );

if (!userCookieHeader) {
  console.error(
    "User session cookie was not returned.",
  );

  process.exit(1);
}

const userCookie =
  userCookieHeader.split(";")[0];

const checks = [
  [
    "dashboard",
    "/api/user/dashboard",
  ],
  [
    "options",
    "/api/user/options",
  ],
  [
    "calendar",
    "/api/user/calendar",
  ],
  [
    "bookings",
    "/api/user/bookings",
  ],
  [
    "stream-options",
    "/api/calendar-stream-options/",
  ],
  [
    "availability",
    (
      "/api/user/" +
      "range-time-availability" +
      `?streamId=${encodeURIComponent(
        streamId,
      )}` +
      "&startDate=2026-11-17" +
      "&endDate=2026-11-17" +
      "&fullDay=true"
    ),
  ],
];

const results = [];

for (
  const [
    name,
    route,
  ] of checks
) {
  const result = await request(
    route,
    {
      headers: {
        cookie: userCookie,
        accept:
          "application/json",
      },
    },
  );

  results.push({
    name,
    route,
    status:
      result.response.status,

    working:
      result.response.status >=
        200 &&
      result.response.status <
        400,

    detail:
      typeof result.body
        ?.detail === "string"
        ? result.body.detail
        : "",
  });
}

console.log(
  "\n===== USER ENDPOINTS =====",
);

console.table(results);

const failures =
  results.filter(
    result =>
      !result.working,
  );

console.log(
  `\nUser working: ${
    results.length -
    failures.length
  }/${results.length}`,
);

if (failures.length > 0) {
  console.log(
    "\nUSER FAILURES",
  );

  console.table(failures);

  process.exit(1);
}

console.log(
  "\nUSER END-TO-END TEST PASSED",
);

console.log(
  JSON.stringify(
    {
      email: userEmail,
      temporaryPassword,
      practiceId,
      streamId,
    },
    null,
    2,
  ),
);
