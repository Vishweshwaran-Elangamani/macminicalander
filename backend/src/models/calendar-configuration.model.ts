import { Schema, model } from "mongoose";
const schema = new Schema(
  {
    configurationId: {
      type: String,
      required: true,
      unique: true,
      default: "PRIMARY",
    },
    maximumBookingDays: { type: Number, default: 7 },
    currentMonthOnly: { type: Boolean, default: false },
    futureMonthRequiresApproval: { type: Boolean, default: false },
    allowPastDates: { type: Boolean, default: false },
    reasonMinLength: { type: Number, default: 5 },
    reasonMaxLength: { type: Number, default: 500 },
    conflictPolicy: {
      type: String,
      enum: ["BLOCK", "REQUIRE_ADMIN_APPROVAL", "ALLOW_WITH_WARNING"],
      default: "BLOCK",
    },
    weekStartsOn: {
      type: String,
      enum: ["SUNDAY", "MONDAY"],
      default: "SUNDAY",
    },
    defaultView: { type: String, enum: ["MONTH", "LIST"], default: "MONTH" },
    showCancelled: { type: Boolean, default: false },
    defaultStartTime: { type: String, default: "09:00" },
    defaultEndTime: { type: String, default: "18:00" },
    allowUserTimeChange: { type: Boolean, default: true },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true, collection: "calendarConfigurations" },
);
export const CalendarConfigurationModel = model(
  "CalendarConfiguration",
  schema,
);
