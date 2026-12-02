import { randomUUID } from "node:crypto";
import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import {
  requireAuthenticatedUser,
  requireAdmin,
} from "../middleware/authentication.js";
import {
  PracticeModel,
  ProjectModel,
  StreamModel,
  TemplateModel,
  CalendarPurposeModel,
} from "../models/organization.models.js";
import { writeAuditLog } from "../services/audit.service.js";

export const organizationRouter = Router();
organizationRouter.use(requireAuthenticatedUser, requireAdmin);

type Actor = { userId: string; email: string; role: string };
const actor = (res: Response) => res.locals.currentUser as Actor;
const param = (value: string | string[] | undefined) =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
const text = z.string().trim().min(2).max(1000);
const reason = z.string().trim().min(5).max(500);
const baseSchema = z.object({
  name: text.max(120),
  description: text.nullable().optional(),
});
const projectSchema = baseSchema.extend({
  practice_id: z.string().min(1).optional(),
  practiceId: z.string().min(1).optional(),
});
const streamSchema = baseSchema.extend({
  practice_id: z.string().min(1).optional(),
  practiceId: z.string().min(1).optional(),
  project_id: z.string().min(1).optional(),
  projectId: z.string().min(1).optional(),
  maximum_templates: z.coerce.number().int().min(1).max(10).optional(),
  maximumVms: z.coerce.number().int().min(1).max(10).optional(),
  default_deletion_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  defaultDeletionTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
});
const templateSchema = z.object({
  practice_id: z.string().min(1).optional(),
  practiceId: z.string().min(1).optional(),
  project_id: z.string().min(1).optional(),
  projectId: z.string().min(1).optional(),
  fabric_id: z.string().min(1).optional(),
  streamId: z.string().min(1).optional(),
  display_name: text.max(150).optional(),
  displayName: text.max(150).optional(),
  expected_vm_name: text.max(255).optional(),
  expectedVmName: text.max(255).optional(),
  terraform_folder: text.max(1000).optional(),
  terraformFolder: text.max(1000).optional(),
  terraform_state_path: z.string().trim().max(1000).nullable().optional(),
  terraformStatePath: z.string().trim().max(1000).nullable().optional(),
});
const purposeSchema = baseSchema.extend({
  audience: z.enum(["USER", "ADMIN"]),
  reason,
});
const reasonSchema = z.object({ reason });

async function audit(
  res: Response,
  action: string,
  entityType: string,
  entityId: string,
  reasonValue?: string,
  previousValue?: unknown,
  newValue?: unknown,
) {
  const current = actor(res);
  await writeAuditLog({
    actorUserId: current.userId,
    actorEmail: current.email,
    actorRole: current.role,
    action,
    entityType,
    entityId,
    reason: reasonValue ?? null,
    previousValue,
    newValue,
    result: "SUCCESS",
  });
}

function practiceDto(value: any) {
  return {
    practiceId: value.practiceId,
    practice_id: value.practiceId,
    name: value.name,
    description: value.description ?? null,
    audience: value.audience ?? "USER",
    status: value.status,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
function projectDto(value: any) {
  return {
    projectId: value.projectId,
    project_id: value.projectId,
    practiceId: value.practiceId,
    practice_id: value.practiceId,
    name: value.name,
    description: value.description ?? null,
    status: value.status,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
function streamDto(value: any) {
  return {
    streamId: value.streamId,
    fabricId: value.streamId,
    fabric_id: value.streamId,
    practiceId: value.practiceId,
    practice_id: value.practiceId,
    projectId: value.projectId,
    project_id: value.projectId,
    name: value.name,
    description: value.description ?? null,
    maximumVms: value.maximumVms,
    maximum_templates: value.maximumVms,
    defaultDeletionTime: value.defaultDeletionTime,
    default_deletion_time: value.defaultDeletionTime,
    enabledVmCount: 0,
    activeBookingCount: 0,
    status: value.status,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
function templateDto(value: any) {
  return {
    templateId: value.templateId,
    template_id: value.templateId,
    practiceId: value.practiceId,
    practice_id: value.practiceId,
    projectId: value.projectId,
    project_id: value.projectId,
    streamId: value.streamId,
    fabricId: value.streamId,
    fabric_id: value.streamId,
    displayName: value.displayName,
    display_name: value.displayName,
    expectedVmName: value.expectedVmName,
    expected_vm_name: value.expectedVmName,
    terraformFolder: value.terraformFolder,
    terraform_folder: value.terraformFolder,
    terraformStatePath: value.terraformStatePath ?? null,
    terraform_state_path: value.terraformStatePath ?? null,
    enabled: value.enabled,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
function purposeDto(value: any) {
  return {
    purposeId: value.purposeId,
    name: value.name,
    description: value.description ?? null,
    audience: value.audience ?? "USER",
    status: value.status,
    createdByEmail: value.createdByEmail,
    createdAt: value.createdAt,
    updatedByEmail: value.updatedByEmail ?? null,
    updatedAt: value.updatedAt,
  };
}

organizationRouter.get("/practices", async (_req, res, next) => {
  try {
    res.json({
      practices: (
        await PracticeModel.find({ status: { $ne: "DELETED" } }).sort({
          name: 1,
        })
      ).map(practiceDto),
    });
  } catch (e) {
    next(e);
  }
});
organizationRouter.post("/practices", async (req, res, next) => {
  try {
    const body = baseSchema.parse(req.body);
    const current = actor(res);
    const item = await PracticeModel.create({
      practiceId: randomUUID(),
      name: body.name,
      description: body.description ?? null,
      createdBy: current.userId,
    });
    await audit(
      res,
      "PRACTICE_CREATED",
      "PRACTICE",
      item.practiceId,
      undefined,
      undefined,
      practiceDto(item),
    );
    res.status(201).json({
      message: "Practice created successfully.",
      practice: practiceDto(item),
    });
  } catch (e) {
    next(e);
  }
});
organizationRouter.put("/practices/:id", async (req, res, next) => {
  try {
    const body = baseSchema.parse(req.body);
    const item = await PracticeModel.findOne({
      practiceId: param(req.params.id),
      status: { $ne: "DELETED" },
    });
    if (!item) {
      res.status(404).json({ detail: "Practice not found." });
      return;
    }
    const before = practiceDto(item);
    item.name = body.name;
    item.description = body.description ?? null;
    item.updatedBy = actor(res).userId;
    await item.save();
    await audit(
      res,
      "PRACTICE_UPDATED",
      "PRACTICE",
      item.practiceId,
      undefined,
      before,
      practiceDto(item),
    );
    res.json({
      message: "Practice updated successfully.",
      practice: practiceDto(item),
    });
  } catch (e) {
    next(e);
  }
});

organizationRouter.get("/projects", async (req, res, next) => {
  try {
    const filter: any = { status: { $ne: "DELETED" } };
    if (typeof req.query.practice_id === "string")
      filter.practiceId = req.query.practice_id;
    res.json({
      projects: (await ProjectModel.find(filter).sort({ name: 1 })).map(
        projectDto,
      ),
    });
  } catch (e) {
    next(e);
  }
});
organizationRouter.post("/projects", async (req, res, next) => {
  try {
    const body = projectSchema.parse(req.body);
    const practiceId = body.practiceId ?? body.practice_id ?? "";
    if (!(await PracticeModel.exists({ practiceId, status: "ACTIVE" }))) {
      res.status(422).json({ detail: "Active Practice not found." });
      return;
    }
    const current = actor(res);
    const item = await ProjectModel.create({
      projectId: randomUUID(),
      practiceId,
      name: body.name,
      description: body.description ?? null,
      createdBy: current.userId,
    });
    await audit(
      res,
      "PROJECT_CREATED",
      "PROJECT",
      item.projectId,
      undefined,
      undefined,
      projectDto(item),
    );
    res.status(201).json({
      message: "Project created successfully.",
      project: projectDto(item),
    });
  } catch (e) {
    next(e);
  }
});

organizationRouter.get(
  ["/streams", "/fabrics"],
  async (_request, response, next) => {
    try {
      const streams = await StreamModel.find({
        status: {
          $ne: "DELETED",
        },
      })
        .sort({
          name: 1,
        })
        .lean();

      const practiceIds = [
        ...new Set(streams.map((stream) => stream.practiceId).filter(Boolean)),
      ];

      const practices = await PracticeModel.find({
        practiceId: {
          $in: practiceIds,
        },
      }).lean();

      const practiceNameById = new Map(
        practices.map((practice) => [practice.practiceId, practice.name]),
      );

      const items = streams.map((stream) => {
        const dto = streamDto(stream);

        const practiceName = practiceNameById.get(stream.practiceId) ?? "";

        return {
          ...dto,

          practiceName,
          practice_name: practiceName,
        };
      });

      response.json({
        streams: items,
        fabrics: items,
      });
    } catch (error) {
      next(error);
    }
  },
);
organizationRouter.post(["/streams", "/fabrics"], async (req, res, next) => {
  try {
    const body = streamSchema.parse(req.body);
    const practiceId = body.practiceId ?? body.practice_id ?? "";
    let projectId = body.projectId ?? body.project_id ?? "";
    if (!(await PracticeModel.exists({ practiceId, status: "ACTIVE" }))) {
      res.status(422).json({ detail: "Active Practice not found." });
      return;
    }
    if (!projectId) {
      const current = actor(res);
      const internal = await ProjectModel.findOneAndUpdate(
        { practiceId, name: "__SYSTEM_DEFAULT_PROJECT__" },
        {
          $setOnInsert: {
            projectId: randomUUID(),
            practiceId,
            name: "__SYSTEM_DEFAULT_PROJECT__",
            description: "Internal Stream compatibility project.",
            status: "ACTIVE",
            createdBy: current.userId,
          },
        },
        { upsert: true, new: true },
      );
      projectId = internal.projectId;
    }
    const current = actor(res);
    const item = await StreamModel.create({
      streamId: randomUUID(),
      practiceId,
      projectId,
      name: body.name,
      description: body.description ?? null,
      maximumVms: body.maximumVms ?? body.maximum_templates ?? 10,
      defaultDeletionTime:
        body.defaultDeletionTime ?? body.default_deletion_time ?? "18:00",
      createdBy: current.userId,
    });
    await audit(
      res,
      "STREAM_CREATED",
      "STREAM",
      item.streamId,
      undefined,
      undefined,
      streamDto(item),
    );
    const dto = streamDto(item);
    res.status(201).json({
      message: "Stream created successfully.",
      stream: dto,
      fabric: dto,
    });
  } catch (e) {
    next(e);
  }
});
organizationRouter.get("/streams/:id", async (req, res, next) => {
  try {
    const item = await StreamModel.findOne({
      streamId: param(req.params.id),
      status: { $ne: "DELETED" },
    });
    if (!item) {
      res.status(404).json({ detail: "Stream not found." });
      return;
    }
    const vms = await TemplateModel.find({ streamId: item.streamId }).sort({
      expectedVmName: 1,
    });
    const dto: any = streamDto(item);
    dto.approvedVms = vms.map(templateDto);
    res.json({ stream: dto });
  } catch (e) {
    next(e);
  }
});

organizationRouter.get("/templates", async (_req, res, next) => {
  try {
    res.json({
      templates: (await TemplateModel.find().sort({ displayName: 1 })).map(
        templateDto,
      ),
    });
  } catch (e) {
    next(e);
  }
});
organizationRouter.post("/templates", async (req, res, next) => {
  try {
    const body = templateSchema.parse(req.body);
    const practiceId = body.practiceId ?? body.practice_id ?? "";
    const projectId = body.projectId ?? body.project_id ?? "";
    const streamId = body.streamId ?? body.fabric_id ?? "";
    const displayName = body.displayName ?? body.display_name ?? "";
    const expectedVmName =
      body.expectedVmName ?? body.expected_vm_name ?? displayName;
    const terraformFolder = body.terraformFolder ?? body.terraform_folder ?? "";
    if (!(await StreamModel.exists({ streamId, status: "ACTIVE" }))) {
      res.status(422).json({ detail: "Active Stream not found." });
      return;
    }
    const item = await TemplateModel.create({
      templateId: randomUUID(),
      practiceId,
      projectId,
      streamId,
      displayName,
      expectedVmName,
      terraformFolder,
      terraformStatePath:
        body.terraformStatePath ?? body.terraform_state_path ?? null,
      createdBy: actor(res).userId,
    });
    await audit(
      res,
      "TEMPLATE_CREATED",
      "APPROVED_VM",
      item.templateId,
      undefined,
      undefined,
      templateDto(item),
    );
    res.status(201).json({
      message: "Template created successfully.",
      template: templateDto(item),
    });
  } catch (e) {
    next(e);
  }
});

const defaults = [
  ["Release Testing", "Reserve a Stream for release validation."],
  ["Maintenance", "Reserve dates for maintenance activity."],
  ["Internal Testing", "Reserve dates for internal testing."],
  ["Demonstration", "Reserve dates for a demonstration."],
  ["Infrastructure Work", "Reserve dates for infrastructure activity."],
  ["Security Update", "Reserve dates for security maintenance."],
  ["Holiday Shutdown", "Block booking during a shutdown period."],
  ["Other", "Other approved booking purpose."],
];
async function seedPurposes(res: Response) {
  const current = actor(res);
  for (const [name, description] of defaults)
    await CalendarPurposeModel.updateOne(
      { name },
      {
        $setOnInsert: {
          purposeId: randomUUID(),
          name,
          description,
          audience: "USER",
          createdBy: current.userId,
          createdByEmail: current.email,
        },
      },
      { upsert: true },
    );
}
organizationRouter.get("/calendar-purposes", async (req, res, next) => {
  try {
    await seedPurposes(res);

    const includeInactive = req.query.include_inactive === "true";

    const requestedAudience =
      req.query.audience === "USER" || req.query.audience === "ADMIN"
        ? req.query.audience
        : null;

    const filter: Record<string, unknown> = includeInactive
      ? {
          status: {
            $ne: "DELETED",
          },
        }
      : {
          status: "ACTIVE",
        };

    if (requestedAudience) {
      filter.audience = requestedAudience;
    }

    const purposes = await CalendarPurposeModel.find(filter).sort({
      audience: 1,
      name: 1,
    });

    res.json({
      purposes: purposes.map(purposeDto),
    });
  } catch (error) {
    next(error);
  }
});

organizationRouter.post("/calendar-purposes", async (req, res, next) => {
  try {
    const body = purposeSchema.parse(req.body);
    const current = actor(res);
    const item = await CalendarPurposeModel.create({
      purposeId: randomUUID(),
      name: body.name,
      description: body.description ?? null,
      audience: body.audience,
      createdBy: current.userId,
      createdByEmail: current.email,
    });
    await audit(
      res,
      "CALENDAR_PURPOSE_CREATED",
      "CALENDAR_PURPOSE",
      item.purposeId,
      body.reason,
      undefined,
      purposeDto(item),
    );
    res.status(201).json({
      message: "Calendar Purpose created.",
      purpose: purposeDto(item),
    });
  } catch (e) {
    next(e);
  }
});
organizationRouter.put("/calendar-purposes/:id", async (req, res, next) => {
  try {
    const body = purposeSchema.parse(req.body);
    const item = await CalendarPurposeModel.findOne({
      purposeId: param(req.params.id),
      status: { $ne: "DELETED" },
    });
    if (!item) {
      res.status(404).json({ detail: "Purpose not found." });
      return;
    }
    const before = purposeDto(item);
    item.name = body.name;
    item.description = body.description ?? null;
    item.audience = body.audience;
    item.updatedBy = actor(res).userId;
    item.updatedByEmail = actor(res).email;
    await item.save();
    await audit(
      res,
      "CALENDAR_PURPOSE_UPDATED",
      "CALENDAR_PURPOSE",
      item.purposeId,
      body.reason,
      before,
      purposeDto(item),
    );
    res.json({
      message: "Calendar Purpose updated.",
      purpose: purposeDto(item),
    });
  } catch (e) {
    next(e);
  }
});
for (const [action, status] of [
  ["disable", "DISABLED"],
  ["reactivate", "ACTIVE"],
  ["delete", "DELETED"],
] as const) {
  organizationRouter.post(
    `/calendar-purposes/:id/${action}`,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = reasonSchema.parse(req.body);
        const item = await CalendarPurposeModel.findOne({
          purposeId: param(req.params.id),
        });
        if (!item) {
          res.status(404).json({ detail: "Purpose not found." });
          return;
        }
        const before = purposeDto(item);
        item.status = status;
        item.updatedBy = actor(res).userId;
        item.updatedByEmail = actor(res).email;
        if (status === "DELETED") item.deletedAt = new Date();
        await item.save();
        await audit(
          res,
          `CALENDAR_PURPOSE_${action.toUpperCase()}`,
          "CALENDAR_PURPOSE",
          item.purposeId,
          body.reason,
          before,
          purposeDto(item),
        );
        res.json({
          message: `Calendar Purpose changed to ${status}.`,
          purpose: purposeDto(item),
        });
      } catch (e) {
        next(e);
      }
    },
  );
}
