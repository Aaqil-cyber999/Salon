import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../lib/auth";
import {
  fetchNotifications,
  sendBroadcastNotification,
} from "../../lib/push";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Textarea,
  useToast,
} from "../../components/ui";
import { BellIcon } from "../../components/icons";

const initialForm = { title: "", body: "", url: "/" };

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminNotificationsPage() {
  const { session } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState<string | null>(null);

  const inbox = useQuery({
    queryKey: ["admin", "notifications"],
    queryFn: () => fetchNotifications(30),
  });

  const send = useMutation({
    mutationFn: () =>
      sendBroadcastNotification(
        {
          title: form.title.trim(),
          body: form.body.trim(),
          url: form.url.trim() || "/",
        },
        session?.access_token ?? "",
      ),
    onSuccess: (result) => {
      const reached = result.devices
        ? `Pushed to ${result.sent} of ${result.devices} subscribed device${result.devices === 1 ? "" : "s"}.`
        : "Saved to the in-app inbox. No devices have reminders turned on yet.";
      toast.push({
        tone: "success",
        title: "Notification sent",
        description: reached,
      });
      setForm(initialForm);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["admin", "notifications"] });
    },
    onError: (caught) => {
      setError(caught instanceof Error ? caught.message : "Could not send it.");
    },
  });

  function update<K extends keyof typeof initialForm>(
    key: K,
    value: (typeof initialForm)[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="Send an announcement to every customer device that has appointment reminders turned on. The same message appears in the header bell."
      />

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          if (form.title.trim().length < 1) {
            setError("Enter a title.");
            return;
          }
          if (form.body.trim().length < 1) {
            setError("Enter a message.");
            return;
          }
          if (!/^(\/|https:\/\/)/.test(form.url.trim() || "/")) {
            setError("The link must start with / or https://.");
            return;
          }
          send.mutate();
        }}
      >
        <Card className="space-y-3 p-5">
          <Field label="Title" required hint={`${form.title.length}/120`}>
            <Input
              maxLength={120}
              placeholder="New opening hours"
              value={form.title}
              onChange={(event) => update("title", event.target.value)}
            />
          </Field>
          <Field label="Message" required hint={`${form.body.length}/500`}>
            <Textarea
              rows={4}
              maxLength={500}
              placeholder="We are open late on Friday until 8 PM. Book your slot from the shop page."
              value={form.body}
              onChange={(event) => update("body", event.target.value)}
            />
          </Field>
          <Field
            label="Link"
            hint="Optional — a path like /shop/ceylon-fade or an https URL"
          >
            <Input
              maxLength={300}
              placeholder="/"
              value={form.url}
              onChange={(event) => update("url", event.target.value)}
            />
          </Field>

          {error ? <ErrorState message={error} /> : null}

          <div className="flex justify-end">
            <Button type="submit" variant="accent" loading={send.isPending}>
              <BellIcon size={16} /> Send to all devices
            </Button>
          </div>
        </Card>
      </form>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-ink-900">Recent notifications</h2>
        <p className="mt-0.5 text-xs text-ink-500">
          The newest 30 messages shown in the bell.
        </p>

        <div className="mt-3 space-y-2">
          {inbox.isLoading ? (
            <p className="text-xs text-ink-500">Loading…</p>
          ) : inbox.data && inbox.data.length > 0 ? (
            inbox.data.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-ink-100 px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-ink-950">{item.title}</p>
                  <span className="shrink-0 text-[10px] uppercase tracking-wide text-ink-400">
                    {when(item.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-600">
                  {item.body}
                </p>
              </div>
            ))
          ) : (
            <p className="text-xs text-ink-500">Nothing sent yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
