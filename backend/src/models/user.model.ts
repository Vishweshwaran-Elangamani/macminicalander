import {
  Schema,
  model,
  type InferSchemaType,
} from "mongoose";

const userSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    passwordHash: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      required: true,
      enum: [
        "SUPERADMIN",
        "ADMIN",
        "USER",
      ],
      index: true,
    },

    status: {
      type: String,
      required: true,
      enum: [
        "ACTIVE",
        "DISABLED",
      ],
      default: "ACTIVE",
      index: true,
    },

    mustChangePassword: {
      type: Boolean,
      default: true,
    },

    failedLoginAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    lockedUntil: {
      type: Date,
      default: null,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    passwordChangedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "users",
  },
);

userSchema.index(
  {
    role: 1,
    status: 1,
  },
);

export type UserDocument =
  InferSchemaType<typeof userSchema>;

export const UserModel =
  model("User", userSchema);
