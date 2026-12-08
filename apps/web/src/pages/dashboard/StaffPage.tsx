import { Button, PageHeader } from "../../components/ui";
import { PlusIcon } from "../../components/icons";
import { StaffList } from "./staff/StaffList";
import { StaffSheet } from "./staff/StaffSheet";
import { useStaffEditor } from "./staff/useStaffEditor";

export default function StaffPage() {
  const editor = useStaffEditor();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Barbers"
        description="Everyone who takes a chair, and the services they can do."
        action={
          editor.isOwner ? (
            <Button variant="accent" size="sm" onClick={editor.openNew}>
              <PlusIcon size={16} /> Add barber
            </Button>
          ) : undefined
        }
      />

      {!editor.isOwner ? (
        <div className="rounded-2xl border border-ink-100 bg-paper px-4 py-3 text-xs text-ink-500">
          Only the shop owner can add or edit barbers.
        </div>
      ) : null}

      <StaffList editor={editor} />
      <StaffSheet editor={editor} />
    </div>
  );
}
