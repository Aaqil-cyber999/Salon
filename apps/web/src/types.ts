import type {
  AvailabilitySlot,
  BookingStatus,
  BookingView,
  FeePolicy,
  PublicShop,
  PublicShopSummary,
} from "@barberbook/shared";

export type {
  AvailabilitySlot,
  BookingStatus,
  BookingView,
  PublicShop,
  PublicShopSummary,
};

export type PublicShopResponse = { shop: PublicShop };
export type ShopDirectoryResponse = { shops: PublicShopSummary[] };
export type AvailabilityResponse = {
  date: string;
  timeZone: string;
  slots: AvailabilitySlot[];
};
export type AvailabilityDaysResponse = { month: string; dates: string[] };
export type BookingCreateResponse = {
  reference: string;
  manageToken: string | null;
  reused: boolean;
  booking: BookingView | null;
};
export type BookingResponse = { booking: BookingView };
export type LookupResponse = { manageToken: string; booking: BookingView };
export type PhoneLookupItem = {
  shopSlug: string;
  shopName: string;
  timezone: string;
  serviceName: string;
  staffName: string | null;
  startsAt: string;
  status: BookingStatus;
};
export type PhoneLookupResponse = { bookings: PhoneLookupItem[] };

export type PublicQueueBarber = {
  id: string;
  name: string;
  inChair: number;
  waiting: number;
};

export type PublicQueueStatus = {
  allowWalkIns: boolean;
  walkInsWaiting: number;
  inChair: number;
  barbers: PublicQueueBarber[];
  estimatedWaitMinutes: number;
  isOpen: boolean;
  updatedAt: string;
};

export type PublicWalkInStatus = {
  token: string | null;
  status: BookingStatus;
  position: number;
  estimatedWaitMinutes: number;
  serviceName: string;
  staffId: string | null;
  staffName: string | null;
  joinedAt: string;
  shop: {
    slug: string;
    name: string;
    timezone: string;
    currency: string;
  };
  updatedAt: string;
};

export type WalkInJoinResponse = {
  booking: BookingView;
  queue: PublicWalkInStatus;
  statusToken: string;
  reused: boolean;
};

export type ShopRecord = {
  id: string;
  slug: string;
  name: string;
  status: "pending" | "active" | "suspended";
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
  suspendedAt: string | null;
  suspendedReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SettingsRecord = {
  shopId: string;
  bookingMode: "auto" | "approval";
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
  updatedAt: string;
};

export type Membership = {
  shopId: string;
  role: "owner" | "staff";
  memberId: string;
  staffId: string | null;
};

export type ShopDashboardResponse = {
  shop: ShopRecord;
  settings: SettingsRecord;
  membership: Membership;
};

export type ServiceRecord = {
  id: string;
  shopId: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceCents: number;
  appointmentFeeCents: number | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type StaffRecord = {
  id: string;
  shopId: string;
  memberId: string | null;
  displayName: string;
  photoUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  serviceIds: string[];
};

export type WorkingHourRecord = {
  id: string;
  shopId: string;
  staffId: string | null;
  weekday: number;
  startMinute: number;
  endMinute: number;
};

export type ClosureRecord = {
  id: string;
  shopId: string;
  staffId: string | null;
  startsOn: string;
  endsOn: string;
  reason: string | null;
  createdAt: string;
};

export type TimeBlockRecord = {
  id: string;
  shopId: string;
  staffId: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
  createdBy: string | null;
  createdAt: string;
};

export type CustomerSummary = {
  id: string;
  fullName: string | null;
  phoneE164: string;
  createdAt: string;
  lastBookingAt: string | null;
  bookingCount: number;
};

export type ShopStatsRecord = {
  range: "today" | "week" | "month";
  from: string;
  to: string;
  total: number;
  pending: number;
  confirmed: number;
  arrived: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  rejected: number;
  noShow: number;
  collectedRevenueCents: number;
};

export type AdminShopRecord = {
  shop: ShopRecord;
  settings: SettingsRecord;
  ownerEmail: string | null;
  ownerName: string | null;
  bookingCount: number;
  upcomingCount?: number;
  staffCount?: number;
  appointmentCount?: number;
  appointmentCompleted?: number;
  walkInCount?: number;
  walkInCompleted?: number;
};

export type AdminStatsRecord = {
  shops: number;
  activeShops: number;
  suspendedShops: number;
  pendingShops: number;
  bookingsToday: number;
  bookingsUpcoming: number;
};

/* ------------------------------------------------------------------ */
/* Response envelopes                                                 */
/* ------------------------------------------------------------------ */

export type ServicesResponse = { services: ServiceRecord[] };
export type StaffResponse = { staff: StaffRecord[] };
export type WorkingHoursResponse = {
  staffId: string | null;
  hours: WorkingHourRecord[];
};
export type ClosuresResponse = { closures: ClosureRecord[] };
export type TimeBlocksResponse = { timeBlocks: TimeBlockRecord[] };
export type BookingsResponse = {
  bookings: BookingView[];
  nextCursor: string | null;
};
export type TodayResponse = { bookings: BookingView[] };
export type StatsResponse = { stats: ShopStatsRecord };
export type CustomersResponse = { customers: CustomerSummary[] };
export type CustomerDetailResponse = {
  customer: CustomerSummary;
  bookings: BookingView[];
};
export type AdminShopsResponse = { shops: AdminShopRecord[] };
export type AdminShopResponse = AdminShopRecord;
export type AdminStatsResponse = { stats: AdminStatsRecord };
