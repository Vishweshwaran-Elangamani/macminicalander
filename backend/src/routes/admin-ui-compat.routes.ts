import fs from "node:fs/promises";
import path from "node:path";

import { Router, type Response } from "express";

import { z } from "zod";

import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";

import { UserModel } from "../models/user.model.js";

import {
  CalendarPurposeModel,
  PracticeModel,
  StreamModel,
  TemplateModel,
} from "../models/organization.models.js";

import { ReservationModel } from "../models/user-workspace.models.js";

export const adminUiCompatRouter = Router();

adminUiCompatRouter.use(requireAuthenticatedUser, requireAdmin);

const allowedFolderRoot = "/Users/Superadmin";

const availabilitySchema = z.object({
  practiceId: z.string().min(1).optional(),

  practice_id: z.string().min(1).optional(),

  streamId: z.string().min(1).optional(),

  stream_id: z.string().min(1).optional(),

  fabricId: z.string().min(1).optional(),

  startDate: z.string().optional(),

  start_date: z.string().optional(),

  endDate: z.string().optional(),

  end_date: z.string().optional(),

  startTime: z.string().optional(),

  start_time: z.string().optional(),

  endTime: z.string().optional(),

  end_time: z.string().optional(),

  fullDay: z.boolean().optional(),

  full_day: z.boolean().optional(),
});

function minutes(value: string): number {
  const [hoursText, minutesText] = value.split(":");

  const hours = Number(hoursText ?? 0);

  const minute = Number(minutesText ?? 0);

  return hours * 60 + minute;
}

function bookingResponse(booking: Record<string, unknown>) {
  const reservationId = String(booking.reservationId ?? "");

  return {
    ...booking,

    bookingId: reservationId,

    booking_id: reservationId,

    reservationId: reservationId,

    reservation_id: reservationId,
  };
}

async function calendarFilters() {
  const [practices, streams, purposes, users] = await Promise.all([
    PracticeModel.find({
      status: "ACTIVE",
    })
      .sort({
        name: 1,
      })
      .lean(),

    StreamModel.find({
      status: "ACTIVE",
    })
      .sort({
        name: 1,
      })
      .lean(),

    CalendarPurposeModel.find({
      status: "ACTIVE",
    })
      .sort({
        name: 1,
      })
      .lean(),

    UserModel.find(
      {
        role: "USER",
        status: "ACTIVE",
      },
      {
        passwordHash: 0,
      },
    )
      .sort({
        fullName: 1,
      })
      .lean(),
  ]);

  const practiceNameById = new Map(
    practices.map((practice) => [practice.practiceId, practice.name]),
  );

  const normalizedStreams = streams.map((stream) => ({
    streamId: stream.streamId,

    stream_id: stream.streamId,

    fabricId: stream.streamId,

    fabric_id: stream.streamId,

    practiceId: stream.practiceId,

    practice_id: stream.practiceId,

    practiceName: practiceNameById.get(stream.practiceId) ?? "",

    practice_name: practiceNameById.get(stream.practiceId) ?? "",

    projectId: stream.projectId,

    project_id: stream.projectId,

    name: stream.name,

    description: stream.description ?? null,

    status: stream.status,
  }));

  const normalizedPractices = practices.map((practice) => {
    const practiceStreams = normalizedStreams.filter(
      (stream) => stream.practiceId === practice.practiceId,
    );

    return {
      practiceId: practice.practiceId,

      practice_id: practice.practiceId,

      name: practice.name,

      description: practice.description ?? null,

      status: practice.status,

      streams: practiceStreams,

      fabrics: practiceStreams,
    };
  });

  return {
    practices: normalizedPractices,

    streams: normalizedStreams,

    fabrics: normalizedStreams,

    purposes: purposes.map((purpose) => ({
      purposeId: purpose.purposeId,

      purpose_id: purpose.purposeId,

      name: purpose.name,

      description: purpose.description ?? null,

      status: purpose.status,
    })),

    users: users.map((user) => ({
      userId: user.userId,

      user_id: user.userId,

      fullName: user.fullName,

      full_name: user.fullName,

      email: user.email,

      status: user.status,
    })),
  };
}

adminUiCompatRouter.get(
  "/completion/dashboard-occupancy",
  async (_request, response, next) => {
    try {
      const today = new Date().toISOString().slice(0, 10);

      const [
        totalUsers,
        activeStreams,
        approvedVms,
        activeBookings,
        todayBookings,
      ] = await Promise.all([
        UserModel.countDocuments({
          role: "USER",
          status: "ACTIVE",
        }),

        StreamModel.countDocuments({
          status: "ACTIVE",
        }),

        TemplateModel.countDocuments({
          enabled: true,
        }),

        ReservationModel.countDocuments({
          status: {
            $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
          },
        }),

        ReservationModel.find({
          status: {
            $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
          },

          startDate: {
            $lte: today,
          },

          endDate: {
            $gte: today,
          },
        }).lean(),
      ]);

      response.json({
        totalUsers,
        total_users: totalUsers,

        activeStreams,
        active_streams: activeStreams,

        approvedVms,
        approved_vms: approvedVms,

        activeBookings,
        active_bookings: activeBookings,

        occupiedToday: todayBookings.length,

        occupied_today: todayBookings.length,

        bookings: todayBookings.map((booking) =>
          bookingResponse(booking as unknown as Record<string, unknown>),
        ),

        occupancy: todayBookings.map((booking) =>
          bookingResponse(booking as unknown as Record<string, unknown>),
        ),
      });
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get(
  "/completion/calendar-config",
  async (_request, response, next) => {
    try {
      response.json(await calendarFilters());
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get(
  "/full-calendar/filters",
  async (_request, response, next) => {
    try {
      response.json(await calendarFilters());
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get("/full-calendar", async (request, response, next) => {
  try {
    const year =
      typeof request.query.year === "string" ? request.query.year : "";

    const month =
      typeof request.query.month === "string"
        ? request.query.month.padStart(2, "0")
        : "";

    const selectedYear = Number(year);
    const selectedMonth = Number(month);
    const displayStart =
      Number.isInteger(selectedYear) && Number.isInteger(selectedMonth)
        ? [
            selectedYear,
            String(selectedMonth).padStart(2, "0"),
            "01",
          ].join("-")
        : "";
    const nextMonthDaySeven = displayStart
      ? new Date(selectedYear, selectedMonth, 7)
      : null;
    const displayEnd = nextMonthDaySeven
      ? [
          nextMonthDaySeven.getFullYear(),
          String(nextMonthDaySeven.getMonth() + 1).padStart(2, "0"),
          String(nextMonthDaySeven.getDate()).padStart(2, "0"),
        ].join("-")
      : "";

    const filter: Record<string, unknown> = {
      status: {
        $in: [
          "CONFIRMED",
          "ADMIN_TEAM",
          "ADMIN_BOOKING",
          "OVERRIDDEN",
          "REMOVED_BLOCKED",
        ],
      },
    };

    if (displayStart && displayEnd) {
      filter.startDate = { $lte: displayEnd };
      filter.endDate = { $gte: displayStart };
    }

    const reservations = await ReservationModel.find(filter)
      .sort({
        startDate: 1,
        startTime: 1,
      })
      .lean();

    const normalized = reservations.map((reservation) =>
      bookingResponse(reservation as unknown as Record<string, unknown>),
    );

    response.json({
      reservations: normalized,

      bookings: normalized,

      events: normalized,
    });
  } catch (error) {
    next(error);
  }
});

async function availability(requestBody: unknown, response: Response) {
  const body = availabilitySchema.parse(requestBody);

  const streamId = body.streamId ?? body.stream_id ?? body.fabricId ?? "";

  const startDate = body.startDate ?? body.start_date ?? "";

  const endDate = body.endDate ?? body.end_date ?? startDate;

  const fullDay = body.fullDay ?? body.full_day ?? true;

  const startTime = fullDay
    ? "00:00"
    : (body.startTime ?? body.start_time ?? "");

  const endTime = fullDay ? "23:59" : (body.endTime ?? body.end_time ?? "");

  if (!startDate || !endDate) {
    response.status(422).json({ detail: "Date range is required." });

    return;
  }

  const candidates = await ReservationModel.find({
    ...(streamId ? { streamId } : {}),

    status: {
      $in: ["CONFIRMED", "ADMIN_TEAM", "ADMIN_BOOKING"],
    },

    startDate: {
      $lte: endDate,
    },

    endDate: {
      $gte: startDate,
    },
  }).lean();

  const conflicts = candidates.filter((candidate) => {
    if (fullDay || candidate.fullDay) {
      return true;
    }

    return (
      minutes(startTime) < minutes(candidate.endTime) &&
      minutes(endTime) > minutes(candidate.startTime)
    );
  });

  response.json({
    available: conflicts.length === 0,

    conflicts: conflicts.map((conflict) =>
      bookingResponse(conflict as unknown as Record<string, unknown>),
    ),

    occupied: conflicts.length > 0,

    occupiedBookings: conflicts.map((conflict) =>
      bookingResponse(conflict as unknown as Record<string, unknown>),
    ),
  });
}

adminUiCompatRouter.post(
  "/admin-team-calendar/range-time-availability",
  async (request, response, next) => {
    try {
      await availability(request.body, response);
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.post(
  "/full-calendar/range-time-availability",
  async (request, response, next) => {
    try {
      await availability(request.body, response);
    } catch (error) {
      next(error);
    }
  },
);

type TerraformVm = {
  name: string;
  resourceType: string;
  resourceName: string;
  sourceFile: string;
};

type UnresolvedTerraformVm = {
  resourceType: string;
  resourceName: string;
  sourceFile: string;
  expression: string | null;
};

function extractTerraformVmNames(
  content: string,
  sourceFile: string,
): {
  detected: TerraformVm[];
  unresolved: UnresolvedTerraformVm[];
} {
  const detected: TerraformVm[] = [];
  const unresolved: UnresolvedTerraformVm[] = [];

  /*
   * Find Terraform resource declarations while tolerating
   * nested blocks such as connection, provisioner, and network.
   */
  const resourceStart = /resource\s+"([^"]+)"\s+"([^"]+)"\s*\{/g;

  let resourceMatch: RegExpExecArray | null;

  while ((resourceMatch = resourceStart.exec(content)) !== null) {
    const resourceType = resourceMatch[1] || "";

    const resourceName = resourceMatch[2] || "";

    const isVmResource =
      /multipass|virtual_machine|virtualmachine|vm_instance|instance/i.test(
        resourceType,
      );

    if (!isVmResource) {
      continue;
    }

    const blockStart = resourceStart.lastIndex;

    let cursor = blockStart;
    let depth = 1;

    while (cursor < content.length && depth > 0) {
      const character = content[cursor];

      if (character === "{") {
        depth += 1;
      } else if (character === "}") {
        depth -= 1;
      }

      cursor += 1;
    }

    const block = content.slice(blockStart, Math.max(blockStart, cursor - 1));

    const literalMatch = block.match(
      /^\s*(?:name|vm_name|instance_name)\s*=\s*"([^"]+)"\s*$/m,
    );

    if (literalMatch?.[1]) {
      detected.push({
        name: literalMatch[1],
        resourceType,
        resourceName,
        sourceFile,
      });

      continue;
    }

    const expressionMatch = block.match(
      /^\s*(?:name|vm_name|instance_name)\s*=\s*(.+?)\s*$/m,
    );

    unresolved.push({
      resourceType,
      resourceName,
      sourceFile,
      expression: expressionMatch?.[1]?.trim() || null,
    });
  }

  return {
    detected,
    unresolved,
  };
}

const hiddenFolderNames = new Set([
  ".git",
  ".idea",
  ".vscode",
  ".cache",
  ".npm",
  ".ssh",
  "node_modules",
  "dist",
  "build",
  "coverage",
  "logs",
  "tmp",
  "temp",
  "Library",
]);

function shouldHideFolder(folderName: string): boolean {
  return (
    folderName.startsWith(".") ||
    hiddenFolderNames.has(folderName) ||
    folderName === "macmini-fabric-control-mern" ||
    folderName.startsWith("macmini-fabric-control-mern-safe-")
  );
}

async function containsTerraformFile(
  folderPath: string,
  depth = 0,
): Promise<boolean> {
  const maximumDepth = 8;

  if (depth > maximumDepth) {
    return false;
  }

  let entries;

  try {
    entries = await fs.readdir(folderPath, {
      withFileTypes: true,
    });
  } catch {
    return false;
  }

  /*
   * Avoid an unbounded scan if a directory contains an
   * unusually large number of generated entries.
   */
  const inspectedEntries = entries.slice(0, 500);

  if (
    inspectedEntries.some(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".tf"),
    )
  ) {
    return true;
  }

  for (const entry of inspectedEntries) {
    if (!entry.isDirectory() || shouldHideFolder(entry.name)) {
      continue;
    }

    const childPath = path.join(folderPath, entry.name);

    if (await containsTerraformFile(childPath, depth + 1)) {
      return true;
    }
  }

  return false;
}

async function terraformDirectories(folderPath: string) {
  const entries = await fs.readdir(folderPath, {
    withFileTypes: true,
  });

  const candidates = entries.filter(
    (entry) => entry.isDirectory() && !shouldHideFolder(entry.name),
  );

  const results = await Promise.all(
    candidates.map(async (entry) => {
      const entryPath = path.join(folderPath, entry.name);

      const containsTerraform = await containsTerraformFile(entryPath);

      if (!containsTerraform) {
        return null;
      }

      return {
        name: entry.name,
        label: entry.name,
        path: entryPath,
        type: "directory",
        readable: true,
        hidden: false,
        isDirectory: true,
        is_directory: true,
      };
    }),
  );

  return results
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .sort((left, right) => left.name.localeCompare(right.name));
}

type TerraformRootFolder = {
  name: string;
  label: string;
  path: string;
  terraformFiles: string[];
  detectedVmNames: TerraformVm[];
  unresolvedVmNames: UnresolvedTerraformVm[];
};

async function inspectTerraformVmFolder(
  folderPath: string,
): Promise<TerraformRootFolder | null> {
  let entries;

  try {
    entries = await fs.readdir(folderPath, {
      withFileTypes: true,
    });
  } catch {
    return null;
  }

  /*
   * Only inspect .tf files directly inside this folder.
   * Terraform runs the folder as one module.
   */
  const terraformEntries = entries.filter(
    (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".tf"),
  );

  if (terraformEntries.length === 0) {
    return null;
  }

  const detectedVmNames: TerraformVm[] = [];

  const unresolvedVmNames: UnresolvedTerraformVm[] = [];

  for (const terraformEntry of terraformEntries) {
    try {
      const filePath = path.join(folderPath, terraformEntry.name);

      const content = await fs.readFile(filePath, "utf-8");

      const result = extractTerraformVmNames(content, terraformEntry.name);

      detectedVmNames.push(...result.detected);

      unresolvedVmNames.push(...result.unresolved);
    } catch {
      /*
       * One unreadable file should not break the complete
       * Mac Mini folder search.
       */
    }
  }

  /*
   * A generic Terraform folder without a VM resource is not
   * shown in the Approved VM browser.
   */
  if (detectedVmNames.length === 0 && unresolvedVmNames.length === 0) {
    return null;
  }

  const uniqueDetectedVmNames = Array.from(
    new Map(
      detectedVmNames.map((item) => [
        `${item.name}|${item.sourceFile}|${item.resourceName}`,
        item,
      ]),
    ).values(),
  );

  return {
    name: path.basename(folderPath),
    label: path.basename(folderPath),
    path: folderPath,
    terraformFiles: terraformEntries
      .map((entry) => entry.name)
      .sort((left, right) => left.localeCompare(right)),
    detectedVmNames: uniqueDetectedVmNames,
    unresolvedVmNames,
  };
}

async function discoverTerraformVmFolders(
  searchRoot: string,
  maximumDepth = 8,
): Promise<TerraformRootFolder[]> {
  const discovered: TerraformRootFolder[] = [];

  async function visit(folderPath: string, depth: number): Promise<void> {
    if (depth > maximumDepth) {
      return;
    }

    const current = await inspectTerraformVmFolder(folderPath);

    if (current) {
      discovered.push(current);

      /*
       * This folder is already a complete Terraform module.
       * Do not present its internal folders as unrelated roots.
       */
      return;
    }

    let entries;

    try {
      entries = await fs.readdir(folderPath, {
        withFileTypes: true,
      });
    } catch {
      return;
    }

    const childFolders = entries.filter(
      (entry) => entry.isDirectory() && !shouldHideFolder(entry.name),
    );

    for (const child of childFolders) {
      await visit(path.join(folderPath, child.name), depth + 1);
    }
  }

  await visit(searchRoot, 0);

  return discovered.sort((left, right) => left.path.localeCompare(right.path));
}

type ApprovedVmTerraformFolder = {
  name: string;
  label: string;
  path: string;
  terraformFiles: string[];
  detectedVmNames: TerraformVm[];
  unresolvedVmNames: UnresolvedTerraformVm[];
};

function shouldSkipTerraformSearchFolder(folderName: string): boolean {
  const skippedNames = new Set([
    ".git",
    ".idea",
    ".vscode",
    ".cache",
    ".npm",
    ".ssh",
    "node_modules",
    "dist",
    "build",
    "coverage",
    "logs",
    "tmp",
    "temp",
    "Library",
  ]);

  return (
    folderName.startsWith(".") ||
    skippedNames.has(folderName) ||
    folderName === "macmini-fabric-control-mern" ||
    folderName.startsWith("macmini-fabric-control-mern-safe-")
  );
}

async function inspectApprovedVmTerraformFolder(
  folderPath: string,
): Promise<ApprovedVmTerraformFolder | null> {
  let entries;

  try {
    entries = await fs.readdir(folderPath, {
      withFileTypes: true,
    });
  } catch {
    return null;
  }

  const terraformEntries = entries
    .filter(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".tf"),
    )
    .sort((left, right) => left.name.localeCompare(right.name));

  /*
   * Only exact Terraform working folders are returned.
   * Parent directories such as Documents and Downloads are
   * not returned unless they directly contain .tf files.
   */
  if (terraformEntries.length === 0) {
    return null;
  }

  const detectedVmNames: TerraformVm[] = [];

  const unresolvedVmNames: UnresolvedTerraformVm[] = [];

  for (const terraformEntry of terraformEntries) {
    try {
      const terraformPath = path.join(folderPath, terraformEntry.name);

      const content = await fs.readFile(terraformPath, "utf-8");

      const parsed = extractTerraformVmNames(content, terraformEntry.name);

      detectedVmNames.push(...parsed.detected);

      unresolvedVmNames.push(...parsed.unresolved);
    } catch {
      /*
       * One unreadable Terraform file should not break
       * discovery of all other Mac Mini folders.
       */
    }
  }

  /*
   * Approved VM browsing should show only folders containing a
   * recognized VM resource. Generic Terraform modules without
   * a VM resource are excluded.
   */
  if (detectedVmNames.length === 0 && unresolvedVmNames.length === 0) {
    return null;
  }

  const uniqueDetectedVmNames = Array.from(
    new Map(
      detectedVmNames.map((item) => [
        [item.name, item.resourceType, item.resourceName, item.sourceFile].join(
          "|",
        ),
        item,
      ]),
    ).values(),
  );

  return {
    name: path.basename(folderPath),

    label: path.basename(folderPath),

    path: folderPath,

    terraformFiles: terraformEntries.map((entry) => entry.name),

    detectedVmNames: uniqueDetectedVmNames,

    unresolvedVmNames,
  };
}

async function discoverApprovedVmTerraformFolders(
  searchRoot: string,
  maximumDepth = 10,
): Promise<ApprovedVmTerraformFolder[]> {
  const discovered: ApprovedVmTerraformFolder[] = [];

  async function visit(folderPath: string, depth: number): Promise<void> {
    if (depth > maximumDepth) {
      return;
    }

    const exactFolder = await inspectApprovedVmTerraformFolder(folderPath);

    if (exactFolder) {
      discovered.push(exactFolder);

      /*
       * This folder is already the Terraform working module.
       * Do not return parent directories as selectable results.
       */
      return;
    }

    let entries;

    try {
      entries = await fs.readdir(folderPath, {
        withFileTypes: true,
      });
    } catch {
      return;
    }

    const children = entries.filter(
      (entry) =>
        entry.isDirectory() && !shouldSkipTerraformSearchFolder(entry.name),
    );

    for (const child of children) {
      await visit(path.join(folderPath, child.name), depth + 1);
    }
  }

  await visit(searchRoot, 0);

  /*
   * Remove duplicate paths.
   */
  return Array.from(
    new Map(discovered.map((folder) => [folder.path, folder])).values(),
  ).sort((left, right) => left.path.localeCompare(right.path));
}

type FolderTreeNode = {
  name: string;
  path: string;
  type: "directory" | "file";
  readable: boolean;
  exists: boolean;
  size?: number;
  children?: FolderTreeNode[];
};

function isAllowedMacMiniPath(resolved: string) {
  return (
    resolved === allowedFolderRoot ||
    resolved.startsWith(`${allowedFolderRoot}${path.sep}`)
  );
}

async function buildFolderTree(
  folderPath: string,
  depth = 0,
  limits = { maximumDepth: 5, maximumEntries: 300, count: 0 },
): Promise<FolderTreeNode> {
  const node: FolderTreeNode = {
    name: path.basename(folderPath) || folderPath,
    path: folderPath,
    type: "directory",
    readable: true,
    exists: true,
    children: [],
  };
  if (depth >= limits.maximumDepth || limits.count >= limits.maximumEntries) {
    return node;
  }
  let entries;
  try {
    entries = await fs.readdir(folderPath, { withFileTypes: true });
  } catch {
    node.readable = false;
    return node;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (limits.count >= limits.maximumEntries) break;
    if (entry.isSymbolicLink() || shouldHideFolder(entry.name)) continue;
    const entryPath = path.join(folderPath, entry.name);
    limits.count += 1;
    if (entry.isDirectory()) {
      node.children!.push(await buildFolderTree(entryPath, depth + 1, limits));
      continue;
    }
    if (!entry.isFile()) continue;
    let size = 0;
    let readable = true;
    try {
      size = (await fs.stat(entryPath)).size;
      await fs.access(entryPath);
    } catch {
      readable = false;
    }
    node.children!.push({
      name: entry.name,
      path: entryPath,
      type: "file",
      readable,
      exists: true,
      size,
    });
  }
  return node;
}

adminUiCompatRouter.get(
  "/macmini-folders/inspect",
  async (request, response, next) => {
    try {
      const requested = typeof request.query.path === "string"
        ? request.query.path.trim()
        : "";
      if (!requested) {
        response.status(422).json({ detail: "Mac Mini folder path is required." });
        return;
      }
      const resolved = path.resolve(requested);
      if (!isAllowedMacMiniPath(resolved)) {
        response.status(403).json({
          detail: `Folder path must be inside ${allowedFolderRoot}.`,
          exists: false,
          readable: false,
          path: resolved,
        });
        return;
      }
      let stat;
      try {
        stat = await fs.stat(resolved);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        response.status(code === "EACCES" ? 403 : 404).json({
          detail: code === "EACCES"
            ? "The folder exists but is not readable by the backend process."
            : "The folder path does not exist on the Mac Mini.",
          exists: code === "EACCES",
          readable: false,
          path: resolved,
        });
        return;
      }
      if (!stat.isDirectory()) {
        response.status(422).json({
          detail: "The supplied path exists but is a file. Enter a folder path.",
          exists: true,
          readable: true,
          isDirectory: false,
          path: resolved,
        });
        return;
      }
      const [tree, browseEntries, containsTerraform] = await Promise.all([
        buildFolderTree(resolved),
        fs.readdir(resolved, { withFileTypes: true }),
        containsTerraformFile(resolved),
      ]);
      const directTerraformFiles = browseEntries
        .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".tf"))
        .map((entry) => entry.name)
        .sort();
      response.json({
        path: resolved,
        exists: true,
        readable: tree.readable,
        isDirectory: true,
        containsTerraformConfiguration: containsTerraform,
        directTerraformFiles,
        tree,
        inspectedAt: new Date().toISOString(),
        limits: { maximumDepth: 5, maximumEntries: 300 },
      });
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get(
  "/macmini-folders/roots",
  async (_request, response, next) => {
    try {
      const roots = await discoverApprovedVmTerraformFolders(allowedFolderRoot);

      response.json({
        roots,
      });
    } catch (error) {
      next(error);
    }
  },
);

adminUiCompatRouter.get(
  "/macmini-folders/browse",
  async (request, response, next) => {
    try {
      const requested =
        typeof request.query.path === "string"
          ? request.query.path
          : allowedFolderRoot;

      const resolved = path.resolve(requested);

      if (
        resolved !== allowedFolderRoot &&
        !resolved.startsWith(`${allowedFolderRoot}${path.sep}`)
      ) {
        response.status(403).json({
          detail: "Folder path is outside the allowed Mac Mini root.",
        });

        return;
      }

      const entries = await fs.readdir(resolved, {
        withFileTypes: true,
      });

      const directories = await terraformDirectories(resolved);

      const files = entries
        .filter((entry) => entry.isFile())
        .map((entry) => ({
          name: entry.name,
          path: path.join(resolved, entry.name),
          type: "file",
          readable: true,
          hidden: entry.name.startsWith("."),
          isDirectory: false,
          is_directory: false,
        }))
        .sort((left, right) => left.name.localeCompare(right.name));

      const terraformEntries = files.filter((entry) =>
        entry.name.toLowerCase().endsWith(".tf"),
      );

      const terraformFiles = terraformEntries.map((entry) => entry.name);

      const stateEntry = files.find(
        (entry) =>
          entry.name === "terraform.tfstate" || entry.name.endsWith(".tfstate"),
      );

      const detectedVmNames: TerraformVm[] = [];

      const unresolvedVmNames: UnresolvedTerraformVm[] = [];

      for (const terraformEntry of terraformEntries) {
        try {
          const content = await fs.readFile(terraformEntry.path, "utf-8");

          const result = extractTerraformVmNames(content, terraformEntry.name);

          detectedVmNames.push(...result.detected);

          unresolvedVmNames.push(...result.unresolved);
        } catch {
          /*
           * Keep the file visible in the browser even when
           * one file cannot be parsed.
           */
        }
      }

      const uniqueDetectedVmNames = Array.from(
        new Map(
          detectedVmNames.map((item) => [
            `${item.name}|${item.sourceFile}|${item.resourceName}`,
            item,
          ]),
        ).values(),
      );

      const containsTerraformConfiguration = terraformFiles.length > 0;

      const selectable =
        containsTerraformConfiguration && uniqueDetectedVmNames.length > 0;

      response.json({
        currentPath: resolved,
        current_path: resolved,

        parentPath:
          resolved === allowedFolderRoot ? null : path.dirname(resolved),

        parent_path:
          resolved === allowedFolderRoot ? null : path.dirname(resolved),

        directories,
        folders: directories,

        files,

        entries: [...directories, ...files],

        terraformFiles,
        terraform_files: terraformFiles,

        terraformStatePath: stateEntry?.path ?? null,

        terraform_state_path: stateEntry?.path ?? null,

        containsTerraformConfiguration,
        contains_terraform_configuration: containsTerraformConfiguration,

        selectable,

        detectedVmNames: uniqueDetectedVmNames,

        detected_vm_names: uniqueDetectedVmNames,

        unresolvedVmNames,
        unresolved_vm_names: unresolvedVmNames,
      });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code === "ENOENT" || code === "ENOTDIR") {
        response.status(404).json({
          detail: "Folder was not found.",
        });

        return;
      }

      if (code === "EACCES") {
        response.status(403).json({
          detail: "The Mac Mini folder is not readable.",
        });

        return;
      }

      next(error);
    }
  },
);
