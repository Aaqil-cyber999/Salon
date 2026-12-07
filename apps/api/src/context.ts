import type { ShopSettingsRow, Shop, StaffRow } from "@barberbook/db";
import type { BookingMode } from "@barberbook/shared";

export type MembershipContext = {
  shopId: string;
  role: "owner" | "staff";
  memberId: string;
  staffId: string | null;
};

export type AppContext = {
  Bindings: import("./env").Bindings;
  Variables: {
    requestId: string;
    userId: string;
    userEmail: string | null;
    db: import("@barberbook/db").DatabaseHandle;
    shop: Shop;
    settings: ShopSettingsRow;
    membership: MembershipContext;
    staffRow: StaffRow | null;
  };
};

export type ShopContext = {
  shop: Shop;
  settings: ShopSettingsRow;
  membership: MembershipContext;
  bookingMode: BookingMode;
};
