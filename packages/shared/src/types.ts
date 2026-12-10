import type {
  BookingMode,
  BookingSource,
  BookingStatus,
  FeePolicy,
  MemberRole,
  ShopStatus,
} from "./status";

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export type ApiErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "validation_error"
  | "slot_unavailable"
  | "invalid_transition"
  | "rate_limited"
  | "turnstile_failed"
  | "shop_suspended"
  | "booking_limit_reached"
  | "conflict"
  | "internal_error";

export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceCents: number;
  appointmentFeeCents: number;
  totalCents: number;
  sortOrder: number;
  staffIds: string[];
};

export type PublicStaff = {
  id: string;
  displayName: string;
  photoUrl: string | null;
  sortOrder: number;
};

export type PublicWorkingHour = {
  weekday: number;
  startMinute: number;
  endMinute: number;
};

export type PublicShopSummary = Pick<
  PublicShop,
  | "id"
  | "slug"
  | "name"
  | "description"
  | "logoUrl"
  | "addressLine"
  | "city"
  | "phone"
  | "currency"
>;

export type PublicShop = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  accentColor: string | null;
  addressLine: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  whatsappNumber: string | null;
  timezone: string;
  currency: string;
  status: ShopStatus;
  bookingMode: BookingMode;
  feePolicy: FeePolicy;
  feePolicyText: string | null;
  appointmentFeeCents: number;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  bufferMinutes: number;
  allowCustomerCancel: boolean;
  cancelCutoffMinutes: number;
  allowCustomerReschedule: boolean;
  rescheduleCutoffMinutes: number;
  allowWalkIns: boolean;
  services: PublicService[];
  staff: PublicStaff[];
  workingHours: PublicWorkingHour[];
};

export type AvailabilitySlot = {
  startsAt: string;
  staffIds: string[];
};

export type BookingView = {
  id: string;
  reference: string;
  queueToken: string | null;
  status: BookingStatus;
  source: BookingSource;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  serviceId: string | null;
  serviceName: string;
  staffId: string | null;
  staffName: string | null;
  durationMinutes: number;
  servicePriceCents: number;
  appointmentFeeCents: number;
  totalCents: number;
  customerName: string;
  customerPhone: string;
  customerNote: string | null;
  internalNote: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  canCancel: boolean;
  canReschedule: boolean;
  shop: {
    id: string;
    slug: string;
    name: string;
    logoUrl: string | null;
    accentColor: string | null;
    addressLine: string | null;
    city: string | null;
    phone: string | null;
    whatsappNumber: string | null;
    timezone: string;
    currency: string;
    feePolicy: FeePolicy;
    feePolicyText: string | null;
    allowCustomerCancel: boolean;
    cancelCutoffMinutes: number;
    allowCustomerReschedule: boolean;
    rescheduleCutoffMinutes: number;
  };
};

export type MeResponse = {
  profile: {
    id: string;
    email: string;
    fullName: string | null;
    phone: string | null;
  };
  memberships: Array<{
    shopId: string;
    shopName: string;
    shopSlug: string;
    shopStatus: ShopStatus;
    role: MemberRole;
    staffId: string | null;
  }>;
  isPlatformAdmin: boolean;
};

export type ShopSettings = {
  bookingMode: BookingMode;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  bufferMinutes: number;
  appointmentFeeCents: number;
  feePolicy: FeePolicy;
  feePolicyText: string | null;
  allowCustomerCancel: boolean;
  cancelCutoffMinutes: number;
  allowCustomerReschedule: boolean;
  rescheduleCutoffMinutes: number;
  maxActiveBookingsPerPhone: number;
  allowWalkIns: boolean;
};
