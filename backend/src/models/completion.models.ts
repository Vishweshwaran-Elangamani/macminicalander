import { Schema, model } from "mongoose";
const emailSchema = new Schema(
  {
    settingsId: { type: String, default: "PRIMARY", unique: true },
    senderName: { type: String, default: "Mac Mini Fabric Control" },
    senderEmail: { type: String, default: "" },
    replyToEmail: { type: String, default: "" },
    smtpHost: { type: String, default: "smtp.office365.com" },
    smtpPort: { type: Number, default: 587 },
    encryptionMode: { type: String, default: "STARTTLS" },
    smtpUsername: { type: String, default: "" },
    encryptedPassword: { type: String, default: "" },
    enabled: { type: Boolean, default: false },
    maximumRetries: { type: Number, default: 3 },
    connectionTimeoutSeconds: { type: Number, default: 20 },
    lastTestStatus: { type: String, default: null },
    lastTestAt: { type: Date, default: null },
    lastTestError: { type: String, default: null },
  },
  { timestamps: true, collection: "emailSettings" },
);
export const EmailSettingsModel = model("EmailSettings", emailSchema);
