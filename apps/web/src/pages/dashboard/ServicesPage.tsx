import { Button, PageHeader } from "../../components/ui";
import { PlusIcon } from "../../components/icons";
import { ServiceList } from "./services/ServiceList";
import { ServiceSheet } from "./services/ServiceSheet";
import { useServicesEditor } from "./services/useServicesEditor";

export default function ServicesPage() {
  const editor = useServicesEditor();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Services & prices"
        description="What customers can book, how long it takes and what it costs."
        action={
          editor.isOwner ? (
            <Button variant="accent" size="sm" onClick={editor.openNew}>
              <PlusIcon size={16} /> Add service
            </Button>
          ) : undefined
        }
      />

      {!editor.isOwner ? (
        <div className="rounded-2xl border border-ink-100 bg-paper px-4 py-3 text-xs text-ink-500">
          Only the shop owner can change services and prices.
        </div>
      ) : null}

      <ServiceList editor={editor} />
      <ServiceSheet editor={editor} />
    </div>
  );
}
