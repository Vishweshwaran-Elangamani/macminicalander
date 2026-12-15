import { Schema, model } from "mongoose";

const common = {
  name: { type: String, required: true, trim: true },
  description: { type: String, default: null },
  status: {
    type: String,
    enum: ["ACTIVE", "DISABLED", "DELETED"],
    default: "ACTIVE",
    index: true,
  },
  createdBy: { type: String, required: true },
  updatedBy: { type: String, default: null },
  deletedAt: { type: Date, default: null },
};

const practiceSchema = new Schema(
  {
    practiceId: { type: String, required: true, unique: true, index: true },
    ...common,
  },
  { timestamps: true, collection: "practices" },
);
practiceSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

const projectSchema = new Schema(
  {
    projectId: { type: String, required: true, unique: true, index: true },
    practiceId: { type: String, required: true, index: true },
    ...common,
  },
  { timestamps: true, collection: "projects" },
);
projectSchema.index(
  { practiceId: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

const streamSchema = new Schema(
  {
    streamId: { type: String, required: true, unique: true, index: true },
    practiceId: { type: String, required: true, index: true },
    projectId: { type: String, required: true, index: true },
    maximumVms: { type: Number, min: 1, max: 10, default: 10 },
    defaultDeletionTime: { type: String, default: "18:00" },
    ...common,
  },
  { timestamps: true, collection: "streams" },
);
streamSchema.index(
  { practiceId: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

const templateSchema = new Schema(
  {
    templateId: { type: String, required: true, unique: true, index: true },
    practiceId: { type: String, required: true, index: true },
    projectId: { type: String, required: true, index: true },
    streamId: { type: String, required: true, index: true },
    displayName: { type: String, required: true, trim: true },
    expectedVmName: { type: String, required: true, trim: true },
    terraformFolder: { type: String, required: true },
    terraformStatePath: {
      type: String,
      default: null,
    },

    creationCommands: {
      type: [String],
      default: [
        "terraform init",
        "terraform validate",
        "terraform plan",
        "terraform apply",
      ],
      validate: {
        validator: (commands: string[]) => commands.length <= 10,
        message: "Maximum 10 VM commands are allowed.",
      },
    },

    deletionCommands: {
      type: [String],
      default: ["terraform destroy"],
    },

    pathEntryMode: {
      type: String,
      enum: ["BROWSE", "MANUAL"],
      default: "BROWSE",
    },

    enabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: { type: String, required: true },
  },
  { timestamps: true, collection: "approvedVms" },
);

templateSchema.index({ streamId: 1, expectedVmName: 1 }, { unique: true });

const purposeSchema = new Schema(
  {
    purposeId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null },

    audience: {
      type: String,
      enum: ["USER", "ADMIN"],
      default: "USER",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "DISABLED", "DELETED"],
      default: "ACTIVE",
      index: true,
    },
    createdBy: { type: String, required: true },
    createdByEmail: { type: String, required: true },
    updatedBy: { type: String, default: null },
    updatedByEmail: { type: String, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "calendarPurposes" },
);
purposeSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

export const PracticeModel = model("Practice", practiceSchema);
export const ProjectModel = model("Project", projectSchema);
export const StreamModel = model("Stream", streamSchema);
export const TemplateModel = model("ApprovedVm", templateSchema);
export const CalendarPurposeModel = model("CalendarPurpose", purposeSchema);

