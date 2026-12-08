export function BookingRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-ink-500">{label}</span>
      <span className="max-w-[65%] text-right font-medium text-ink-900">
        {value}
      </span>
    </div>
  );
}
