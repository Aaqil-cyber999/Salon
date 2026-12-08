import { useState } from "react";
import type { PublicStaff } from "@barberbook/shared";
import { Avatar } from "../../../components/ui";

/**
 * Placeholder portraits for barbers who have not uploaded a photo yet.
 * Swap these for real uploads (`photoUrl`) once the dashboard supplies them.
 */
const FALLBACK_PORTRAITS = [
  "https://randomuser.me/api/portraits/men/32.jpg",
  "https://randomuser.me/api/portraits/men/75.jpg",
  "https://randomuser.me/api/portraits/men/52.jpg",
];

export function BarberAvatar({
  barber,
  index,
  size = 56,
}: {
  barber: PublicStaff;
  index: number;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const src =
    barber.photoUrl ??
    FALLBACK_PORTRAITS[index % FALLBACK_PORTRAITS.length];

  if (failed) {
    return <Avatar name={barber.displayName} size={size} />;
  }

  return (
    <img
      src={src}
      alt={barber.displayName}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className="shrink-0 rounded-full object-cover ring-2 ring-paper"
      style={{ width: size, height: size }}
    />
  );
}
