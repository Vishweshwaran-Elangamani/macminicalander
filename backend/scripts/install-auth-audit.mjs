import fs from "node:fs";

const file =
  "src/routes/auth.routes.ts";

let source =
  fs.readFileSync(file, "utf8");

const auditImport =
  `import { writeAuditLog } from ` +
  `"../services/audit.service.js";`;

if (!source.includes(auditImport)) {
  const importEnd =
    source.lastIndexOf(
      "\nexport const authRouter",
    );

  if (importEnd === -1) {
    throw new Error(
      "Unable to locate the end of imports.",
    );
  }

  source =
    source.slice(0, importEnd) +
    `\n${auditImport}\n` +
    source.slice(importEnd);
}

if (!source.includes('action: "LOGIN_SUCCESS"')) {
  const loginResponse =
    source.indexOf(
      '      response.json({\n' +
      '        message: "Login successful.",',
    );

  if (loginResponse === -1) {
    throw new Error(
      "Login success response was not found.",
    );
  }

  const loginAudit = `      await writeAuditLog({
        actorUserId: user.userId,
        actorEmail: user.email,
        actorRole: user.role,
        action: "LOGIN_SUCCESS",
        entityType: "SESSION",
        entityId: request.sessionID,
        result: "SUCCESS",
      });

`;

  source =
    source.slice(0, loginResponse) +
    loginAudit +
    source.slice(loginResponse);
}

if (!source.includes('action: "LOGOUT"')) {
  const logoutStart =
    source.indexOf(
      'authRouter.post(\n  "/logout",',
    );

  if (logoutStart === -1) {
    throw new Error(
      "Logout route was not found.",
    );
  }

  const logoutEnd =
    source.indexOf(
      "\n);\n",
      logoutStart,
    );

  if (logoutEnd === -1) {
    throw new Error(
      "Logout route ending was not found.",
    );
  }

  const logoutReplacement = `authRouter.post(
  "/logout",
  async (
    request,
    response,
    next,
  ) => {
    try {
      const actorUserId =
        request.session.userId ?? null;

      const actorEmail =
        request.session.email ?? null;

      const actorRole =
        request.session.role ?? null;

      const sessionId =
        request.sessionID;

      await writeAuditLog({
        actorUserId,
        actorEmail,
        actorRole,
        action: "LOGOUT",
        entityType: "SESSION",
        entityId: sessionId,
        result: "SUCCESS",
      });

      await new Promise<void>(
        (resolve, reject) => {
          request.session.destroy(
            error => {
              if (error) {
                reject(error);
                return;
              }

              resolve();
            },
          );
        },
      );

      response.clearCookie(
        "fabric_control_mern_session",
      );

      response.json({
        message: "Logout successful.",
      });
    } catch (error) {
      next(error);
    }
  },
);`;

  source =
    source.slice(0, logoutStart) +
    logoutReplacement +
    source.slice(logoutEnd + 4);
}

fs.writeFileSync(
  file,
  source,
  "utf8",
);

console.log(
  "Authentication audit logging installed.",
);
