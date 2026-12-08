import { PageHeader } from "../../components/ui";
import { BlockedTimeSection } from "./time-off/BlockedTimeSection";
import { ClosuresSection } from "./time-off/ClosuresSection";
import { useTimeOff } from "./time-off/useTimeOff";

export default function TimeOffPage() {
  const timeOff = useTimeOff();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Holidays & time off"
        description="Close the shop for a holiday, or block a chair for an hour."
      />
      <ClosuresSection timeOff={timeOff} />
      <BlockedTimeSection timeOff={timeOff} />
    </div>
  );
}
