import { randomUUID } from "node:crypto";
import { Router, type Response } from "express";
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
} from "../models/organization.models.js";
import { writeAuditLog } from "../services/audit.service.js";

export const adminVmRouter = Router();
adminVmRouter.use(requireAuthenticatedUser, requireAdmin);
type Actor = { userId: string; email: string; role: string };
const actor = (response: Response) => response.locals.currentUser as Actor;
const parameter = (value: string | string[] | undefined) =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
const nameText = z.string().trim().min(2).max(150);
const streamInput = z.object({
  name: nameText,
  description: z.string().trim().max(1000).nullable().optional(),
  practiceId: z.string().min(1).optional(),
  practice_id: z.string().min(1).optional(),
  projectId: z.string().min(1).optional(),
  project_id: z.string().min(1).optional(),
  maximumVms: z.coerce.number().int().min(1).max(100).optional(),
  maximum_templates: z.coerce.number().int().min(1).max(100).optional(),
  defaultDeletionTime: z.string().optional(),
  default_deletion_time: z.string().optional(),
});
const vmInput = z.object({
  practiceId: z.string().min(1).optional(),
  practice_id: z.string().min(1).optional(),
  projectId: z.string().min(1).optional(),
  project_id: z.string().min(1).optional(),
  streamId: z.string().min(1).optional(),
  fabricId: z.string().min(1).optional(),
  fabric_id: z.string().min(1).optional(),
  displayName: nameText.optional(),
  display_name: nameText.optional(),
  expectedVmName: nameText.optional(),
  expected_vm_name: nameText.optional(),
  exactVmName: nameText.optional(),
  exact_vm_name: nameText.optional(),
  terraformFolder: z.string().trim().min(1).max(1000).optional(),
  terraform_folder: z.string().trim().min(1).max(1000).optional(),
  configurationFolder: z.string().trim().min(1).max(1000).optional(),
  configuration_folder: z.string().trim().min(1).max(1000).optional(),
  terraformStatePath: z.string().trim().max(1000).nullable().optional(),
  terraform_state_path: z.string().trim().max(1000).nullable().optional(),
  creationCommands: z.array(z.string().trim().min(1).max(2000)).min(1).max(10).optional(),
  creation_commands: z.array(z.string().trim().min(1).max(2000)).min(1).max(10).optional(),

  deletionCommands:
    z.array(z.string().trim().min(1).max(2000))
      .min(1).max(10).optional(),

  deletion_commands:
    z.array(z.string().trim().min(1).max(2000))
      .min(1).max(10).optional(),






  enabled: z.boolean().optional(),
});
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
    status: value.status,
    maximumVms: value.maximumVms,
    maximum_templates: value.maximumVms,
    defaultDeletionTime: value.defaultDeletionTime,
    default_deletion_time: value.defaultDeletionTime,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
function vmDto(value: any) {
  return {
    templateId: value.templateId,
    approvedVmId: value.templateId,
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
    creationCommands: value.creationCommands ?? [],
    creation_commands: value.creationCommands ?? [],

    deletionCommands: value.deletionCommands ?? [],
    deletion_commands: value.deletionCommands ?? [],

    enabled: value.enabled,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}
async function audit(
  response: Response,
  action: string,
  entityType: string,
  entityId: string,
  newValue?: unknown,
) {
  const a = actor(response);
  await writeAuditLog({
    actorUserId: a.userId,
    actorEmail: a.email,
    actorRole: a.role,
    action,
    entityType,
    entityId,
    newValue,
    result: "SUCCESS",
  });
}
adminVmRouter.get("/fabrics", async (_request, response, next) => {
  try {
    const fabrics = (
      await StreamModel.find({ status: { $ne: "DELETED" } }).sort({ name: 1 })
    ).map(streamDto);
    response.json({ fabrics, streams: fabrics });
  } catch (error) {
    next(error);
  }
});
adminVmRouter.post("/fabrics", async (request, response, next) => {
  try {
    const body = streamInput.parse(request.body);
    const practiceId = body.practiceId ?? body.practice_id ?? "";
    if (!(await PracticeModel.exists({ practiceId, status: "ACTIVE" }))) {
      response.status(422).json({ detail: "Active Practice not found." });
      return;
    }
    let projectId = body.projectId ?? body.project_id ?? "";
    if (!projectId) {
      const a = actor(response);
      const project = await ProjectModel.findOneAndUpdate(
        { practiceId, name: "__SYSTEM_DEFAULT_PROJECT__" },
        {
          $setOnInsert: {
            projectId: randomUUID(),
            practiceId,
            name: "__SYSTEM_DEFAULT_PROJECT__",
            description: "Internal compatibility project.",
            status: "ACTIVE",
            createdBy: a.userId,
          },
        },
        { upsert: true, new: true },
      );
      projectId = project.projectId;
    }
    const a = actor(response);
    const item = await StreamModel.create({
      streamId: randomUUID(),
      practiceId,
      projectId,
      name: body.name,
      description: body.description ?? null,
      status: "ACTIVE",
      maximumVms: body.maximumVms ?? body.maximum_templates ?? 10,
      defaultDeletionTime:
        body.defaultDeletionTime ?? body.default_deletion_time ?? "18:00",
      createdBy: a.userId,
    });
    const dto = streamDto(item);
    await audit(response, "STREAM_CREATED", "STREAM", item.streamId, dto);
    response.status(201).json({
      message: "Fabric created successfully.",
      fabric: dto,
      stream: dto,
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      response.status(409).json({
        detail: "A Stream with this name already exists in the Practice.",
      });
      return;
    }
    next(error);
  }
});
adminVmRouter.put("/fabrics/:id", async (request, response, next) => {
  try {
    const body = streamInput.partial().parse(request.body);
    const item = await StreamModel.findOne({
      streamId: parameter(request.params.id),
      status: { $ne: "DELETED" },
    });
    if (!item) {
      response.status(404).json({ detail: "Fabric not found." });
      return;
    }
    if (body.name) item.name = body.name;
    if (body.description !== undefined) item.description = body.description;
    if (body.maximumVms ?? body.maximum_templates)
      item.maximumVms =
        body.maximumVms ?? body.maximum_templates ?? item.maximumVms;
    if (body.defaultDeletionTime ?? body.default_deletion_time)
      item.defaultDeletionTime =
        body.defaultDeletionTime ??
        body.default_deletion_time ??
        item.defaultDeletionTime;
    item.updatedBy = actor(response).userId;
    await item.save();
    const dto = streamDto(item);
    await audit(response, "STREAM_UPDATED", "STREAM", item.streamId, dto);
    response.json({
      message: "Fabric updated successfully.",
      fabric: dto,
      stream: dto,
    });
  } catch (error) {
    next(error);
  }
});
adminVmRouter.get("/approved-vms", async (_request, response, next) => {
  try {
    const approvedVms = (
      await TemplateModel.find().sort({ displayName: 1 })
    ).map(vmDto);
    response.json({
      approvedVms,
      approved_vms: approvedVms,
      templates: approvedVms,
    });
  } catch (error) {
    next(error);
  }
});
adminVmRouter.post("/approved-vms", async (request, response, next) => {
  try {
    const body = vmInput.parse(request.body);
    const streamId = body.streamId ?? body.fabricId ?? body.fabric_id ?? "";
    const stream = await StreamModel.findOne({ streamId, status: "ACTIVE" });
    if (!stream) {
      response.status(422).json({ detail: "Active Fabric/Stream not found." });
      return;
    }
    const displayName = body.displayName ?? body.display_name ?? "";
    const expectedVmName =
      body.expectedVmName ?? body.expected_vm_name ?? displayName;
    const terraformFolder = body.terraformFolder ?? body.terraform_folder ?? "";
    if (!displayName || !expectedVmName || !terraformFolder) {
      response.status(422).json({
        detail:
          "Display name, expected VM name, and Terraform folder are required.",
      });
      return;
    }
    const item = await TemplateModel.create({
      templateId: randomUUID(),
      practiceId: body.practiceId ?? body.practice_id ?? stream.practiceId,
      projectId: body.projectId ?? body.project_id ?? stream.projectId,
      streamId,
      displayName,
      expectedVmName,
      terraformFolder,
      terraformStatePath:
        body.terraformStatePath ?? body.terraform_state_path ?? null,
      creationCommands: body.creationCommands ?? body.creation_commands ?? [],

      deletionCommands:
        body.deletionCommands
        ?? body.deletion_commands
        ?? ["terraform destroy -auto-approve"],




      enabled: body.enabled ?? true,
      createdBy: actor(response).userId,
    });
    const dto = vmDto(item);
    await audit(
      response,
      "APPROVED_VM_CREATED",
      "APPROVED_VM",
      item.templateId,
      dto,
    );
    response.status(201).json({
      message: "Approved VM created successfully.",
      approvedVm: dto,
      approved_vm: dto,
      template: dto,
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      const body = vmInput.safeParse(request.body);
      if (body.success) {
        const streamId =
          body.data.streamId ?? body.data.fabricId ?? body.data.fabric_id ?? "";
        const terraformFolder =
          body.data.terraformFolder ??
          body.data.terraform_folder ??
          body.data.configurationFolder ??
          body.data.configuration_folder ??
          "";
        const folderName =
          terraformFolder.split("/").filter(Boolean).at(-1) ?? "";
        const expectedVmName =
          body.data.expectedVmName ??
          body.data.expected_vm_name ??
          body.data.exactVmName ??
          body.data.exact_vm_name ??
          folderName;
        const existing = await TemplateModel.findOne({
          streamId,
          expectedVmName,
        });
        if (existing) {
          const dto = vmDto(existing);
          response.status(200).json({
            message:
              "Configuration folder was already registered; the existing record was loaded.",
            approvedVm: dto,
            approved_vm: dto,
            template: dto,
            alreadyExisted: true,
          });
          return;
        }
      }
      response.status(409).json({
        detail:
          "This configuration folder is already registered for the selected Fabric.",
      });
      return;
    }
    next(error);
  }
});
adminVmRouter.put("/approved-vms/:id", async (request, response, next) => {
  try {
    const body = vmInput.partial().parse(request.body);
    const item = await TemplateModel.findOne({
      templateId: parameter(request.params.id),
    });
    if (!item) {
      response.status(404).json({ detail: "Approved VM not found." });
      return;
    }
    if (body.displayName ?? body.display_name)
      item.displayName =
        body.displayName ?? body.display_name ?? item.displayName;
    if (body.expectedVmName ?? body.expected_vm_name)
      item.expectedVmName =
        body.expectedVmName ?? body.expected_vm_name ?? item.expectedVmName;
    if (body.terraformFolder ?? body.terraform_folder)
      item.terraformFolder =
        body.terraformFolder ?? body.terraform_folder ?? item.terraformFolder;
    if (
      body.terraformStatePath !== undefined ||
      body.terraform_state_path !== undefined
    )
      item.terraformStatePath =
        body.terraformStatePath ?? body.terraform_state_path ?? null;
    if (body.creationCommands !== undefined || body.creation_commands !== undefined)
      item.creationCommands = body.creationCommands ?? body.creation_commands ?? [];

    if (
      body.deletionCommands !== undefined
      || body.deletion_commands !== undefined
    ) {
      item.deletionCommands =
        body.deletionCommands
        ?? body.deletion_commands
        ?? [];
    }

    if (body.enabled !== undefined) item.enabled = body.enabled;
    await item.save();
    const dto = vmDto(item);
    await audit(
      response,
      "APPROVED_VM_UPDATED",
      "APPROVED_VM",
      item.templateId,
      dto,
    );
    response.json({
      message: "Approved VM updated successfully.",
      approvedVm: dto,
      approved_vm: dto,
      template: dto,
    });
  } catch (error) {
    next(error);
  }
});
adminVmRouter.delete("/approved-vms/:id", async (request, response, next) => {
  try {
    const item = await TemplateModel.findOneAndDelete({
      templateId: parameter(request.params.id),
    });
    if (!item) {
      response.status(404).json({ detail: "Approved VM not found." });
      return;
    }
    await audit(
      response,
      "APPROVED_VM_DELETED",
      "APPROVED_VM",
      item.templateId,
    );
    response.json({ message: "Approved VM deleted successfully." });
  } catch (error) {
    next(error);
  }
});

