import type { BookingMode, FeePolicy } from "@barberbook/shared";
import type { SettingsRecord } from "../../../types";

export type SettingsDraft = {
  bookingMode: BookingMode;
  slotIntervalMinutes: string;
  minNoticeMinutes: string;
  maxAdvanceDays: string;
  bufferMinutes: string;
  appointmentFee: string;
  feePolicy: FeePolicy;
  feePolicyText: string;
  allowCustomerCancel: boolean;
  cancelCutoffMinutes: string;
  allowCustomerReschedule: boolean;
  rescheduleCutoffMinutes: string;
  maxActiveBookingsPerPhone: string;
  allowWalkIns: boolean;
};

export const emptySettingsDraft: SettingsDraft = {
  bookingMode: "auto",
  slotIntervalMinutes: "15",
  minNoticeMinutes: "60",
  maxAdvanceDays: "30",
  bufferMinutes: "0",
  appointmentFee: "0",
  feePolicy: "unspecified",
  feePolicyText: "",
  allowCustomerCancel: true,
  cancelCutoffMinutes: "120",
  allowCustomerReschedule: true,
  rescheduleCutoffMinutes: "120",
  maxActiveBookingsPerPhone: "2",
  allowWalkIns: true,
};

export function draftFromSettings(settings: SettingsRecord): SettingsDraft {
  return {
    bookingMode: settings.bookingMode,
    slotIntervalMinutes: String(settings.slotIntervalMinutes),
    minNoticeMinutes: String(settings.minNoticeMinutes),
    maxAdvanceDays: String(settings.maxAdvanceDays),
    bufferMinutes: String(settings.bufferMinutes),
    appointmentFee: String(settings.appointmentFeeCents / 100),
    feePolicy: settings.feePolicy,
    feePolicyText: settings.feePolicyText ?? "",
    allowCustomerCancel: settings.allowCustomerCancel,
    cancelCutoffMinutes: String(settings.cancelCutoffMinutes),
    allowCustomerReschedule: settings.allowCustomerReschedule,
    rescheduleCutoffMinutes: String(settings.rescheduleCutoffMinutes),
    maxActiveBookingsPerPhone: String(settings.maxActiveBookingsPerPhone),
    allowWalkIns: settings.allowWalkIns,
  };
}

/** Turns the text inputs into the payload the API expects, with validation. */
export function settingsPayload(draft: SettingsDraft) {
  const integers = {
    slotIntervalMinutes: Number(draft.slotIntervalMinutes),
    minNoticeMinutes: Number(draft.minNoticeMinutes),
    maxAdvanceDays: Number(draft.maxAdvanceDays),
    bufferMinutes: Number(draft.bufferMinutes),
    appointmentFeeCents: Math.round(Number(draft.appointmentFee) * 100),
    cancelCutoffMinutes: Number(draft.cancelCutoffMinutes),
    rescheduleCutoffMinutes: Number(draft.rescheduleCutoffMinutes),
    maxActiveBookingsPerPhone: Number(draft.maxActiveBookingsPerPhone),
  };
  for (const [key, value] of Object.entries(integers)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error("Check the numbers — they cannot be negative.");
    }
    if (key !== "appointmentFeeCents" && !Number.isInteger(value)) {
      throw new Error("Use whole numbers for timing settings.");
    }
  }
  return {
    ...integers,
    bookingMode: draft.bookingMode,
    feePolicy: draft.feePolicy,
    feePolicyText: draft.feePolicyText.trim() || null,
    allowCustomerCancel: draft.allowCustomerCancel,
    allowCustomerReschedule: draft.allowCustomerReschedule,
    allowWalkIns: draft.allowWalkIns,
  };
}
