import {
  Schema,
  model,
} from "mongoose";

const passwordHistorySchema =
  new Schema(
    {
      passwordHistoryId: {
        type: String,
        required: true,
        unique: true,
        index: true,
      },

      userId: {
        type: String,
        required: true,
        index: true,
      },

      passwordHash: {
        type: String,
        required: true,
      },

      changedAt: {
        type: Date,
        required: true,
        default: Date.now,
      },
    },
    {
      timestamps: true,
      collection: "passwordHistory",
    },
  );

passwordHistorySchema.index({
  userId: 1,
  changedAt: -1,
});

export const PasswordHistoryModel =
  model(
    "PasswordHistory",
    passwordHistorySchema,
  );
