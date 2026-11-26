import { Schema, model } from "mongoose";

const controllerSettingsSchema = new Schema(
  {
    settingsId: {
      type: String,
      required: true,
      unique: true,
      default: "PRIMARY",
    },

    controllerEnabled: {
      type: Boolean,
      default: false,
    },

    monitoringEnabled: {
      type: Boolean,
      default: false,
    },

    notificationsEnabled: {
      type: Boolean,
      default: false,
    },

    terminalWarningsEnabled: {
      type: Boolean,
      default: false,
    },

    provisioningEnabled: {
      type: Boolean,
      default: false,
    },

    automaticDeletionEnabled: {
      type: Boolean,
      default: false,
    },

    enforcementMode: {
      type: String,
      enum: ["OFF", "MONITOR_ONLY", "NOTIFY_ONLY", "WARN_AND_STOP", "STRICT"],
      default: "OFF",
    },

    firstActivationAt: {
      type: Date,
      default: null,
    },

    lastEnabledAt: {
      type: Date,
      default: null,
    },

    lastDisabledAt: {
      type: Date,
      default: null,
    },

    updatedBy: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "controllerSettings",
  },
);

export const ControllerSettingsModel = model(
  "ControllerSettings",
  controllerSettingsSchema,
);
