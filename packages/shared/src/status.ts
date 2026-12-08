export const bookingStatuses = [
  "pending",
  "confirmed",
  "arrived",
  "in_progress",
  "completed",
  "cancelled",
  "rejected",
  "no_show",
] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

export const bookingSources = ["online", "walk_in", "manual"] as const;
export type BookingSource = (typeof bookingSources)[number];

export const bookingModes = ["auto", "approval"] as const;
export type BookingMode = (typeof bookingModes)[number];

export const feePolicies = [
  "unspecified",
  "refundable",
  "non_refundable",
  "custom",
] as const;
export type FeePolicy = (typeof feePolicies)[number];

export const shopStatuses = ["pending", "active", "suspended"] as const;
export type ShopStatus = (typeof shopStatuses)[number];

export const memberRoles = ["owner", "staff"] as const;
export type MemberRole = (typeof memberRoles)[number];

export const changedByKinds = ["customer", "shop_user", "system"] as const;
export type ChangedByKind = (typeof changedByKinds)[number];

/** Allowed status transitions. Terminal states have no outgoing transitions. */
export const statusTransitions: Record<BookingStatus, readonly BookingStatus[]> = {
  pending: ["confirmed", "rejected", "cancelled"],
  confirmed: ["arrived", "in_progress", "no_show", "cancelled"],
  arrived: ["in_progress", "cancelled"],
  in_progress: ["completed"],
  completed: [],
  cancelled: [],
  rejected: [],
  no_show: [],
};

export function canTransition(
  from: BookingStatus,
  to: BookingStatus,
): boolean {
  return statusTransitions[from].includes(to);
}

export const terminalStatuses: readonly BookingStatus[] = [
  "completed",
  "cancelled",
  "rejected",
  "no_show",
];

export function isActiveStatus(status: BookingStatus): boolean {
  return !terminalStatuses.includes(status);
}

export const statusLabels: Record<BookingStatus, string> = {
  pending: "Pending approval",
  confirmed: "Confirmed",
  arrived: "Arrived",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  rejected: "Rejected",
  no_show: "No-show",
};

/** Short labels for dense dashboard cards. */
export const statusShortLabels: Record<BookingStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  arrived: "Arrived",
  in_progress: "In chair",
  completed: "Done",
  cancelled: "Cancelled",
  rejected: "Rejected",
  no_show: "No-show",
};

export type StatusTone =
  | "neutral"
  | "warning"
  | "success"
  | "info"
  | "danger"
  | "muted";

export const statusTones: Record<BookingStatus, StatusTone> = {
  pending: "warning",
  confirmed: "info",
  arrived: "success",
  in_progress: "success",
  completed: "muted",
  cancelled: "danger",
  rejected: "danger",
  no_show: "danger",
};

export const feePolicyLabels: Record<FeePolicy, string> = {
  unspecified: "Ask the shop",
  refundable: "Refundable",
  non_refundable: "Non-refundable",
  custom: "Shop policy",
};

export const bookingModeLabels: Record<BookingMode, string> = {
  auto: "Confirm instantly",
  approval: "Approve each request",
};

/**
 * Which status changes a shop user may trigger from the dashboard, per
 * current status. Cancellation is always available for non-terminal states.
 */
export function dashboardActions(status: BookingStatus): BookingStatus[] {
  switch (status) {
    case "pending":
      return ["confirmed", "rejected", "cancelled"];
    case "confirmed":
      return ["arrived", "in_progress", "no_show", "cancelled"];
    case "arrived":
      return ["in_progress", "cancelled"];
    case "in_progress":
      return ["completed"];
    default:
      return [];
  }
}

export function actionLabel(to: BookingStatus): string {
  switch (to) {
    case "confirmed":
      return "Confirm";
    case "rejected":
      return "Reject";
    case "arrived":
      return "Arrived";
    case "in_progress":
      return "Start";
    case "completed":
      return "Complete";
    case "no_show":
      return "No-show";
    case "cancelled":
      return "Cancel";
    default:
      return to;
  }
}
