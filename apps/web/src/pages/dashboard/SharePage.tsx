import { QRCodeSVG } from "qrcode.react";
import { useActiveShopId } from "../../lib/shop";
import { useShopHome } from "../../lib/dashboard";
import { useToast } from "../../components/ui";
import { Button, Card, PageHeader, Skeleton } from "../../components/ui";
import { CopyIcon, QrIcon, ShareIcon, WhatsAppIcon } from "../../components/icons";

export default function SharePage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const toast = useToast();

  const shop = home.data?.shop;
  const url = shop ? `${window.location.origin}/shop/${shop.slug}` : "";
  const message = shop
    ? `Book your next cut at ${shop.name}: ${url}`
    : "";

  function copy(value: string, label: string) {
    void navigator.clipboard
      .writeText(value)
      .then(() => toast.push({ tone: "success", title: `${label} copied.` }))
      .catch(() =>
        toast.push({
          tone: "error",
          title: "Could not copy",
          description: "Select the text and copy it manually.",
        }),
      );
  }

  if (home.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Share & QR"
        description="One link for your bio, your status and your counter."
      />

      {shop?.status === "suspended" ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Your shop is paused, so this link will not accept bookings until it is
          reactivated.
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-ink-900">Your booking link</h2>
          <p className="mt-1 text-xs text-ink-500">
            Anyone with this link can see your services and open times.
          </p>
          <div className="mt-3 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
            <p className="break-all font-mono text-xs text-ink-700">{url}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="accent" onClick={() => copy(url, "Link")}>
              <CopyIcon size={15} /> Copy link
            </Button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
            >
              <Button variant="secondary">
                <WhatsAppIcon size={15} /> WhatsApp
              </Button>
            </a>
            <a href={url} target="_blank" rel="noreferrer">
              <Button variant="ghost">
                <ShareIcon size={15} /> Open page
              </Button>
            </a>
          </div>

          <div className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-xs leading-relaxed text-ink-500">
            <p className="font-semibold text-ink-800">Where to put it</p>
            <p>· Instagram bio and story link</p>
            <p>· WhatsApp business profile and status</p>
            <p>· Google Business profile website field</p>
            <p>· A printed QR code at the counter</p>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 bg-ink-50/60 px-5 py-3">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
              <QrIcon size={14} /> Counter poster
            </p>
          </div>
          <div className="flex flex-col items-center px-5 py-6 text-center">
            <div className="rounded-2xl border border-ink-100 bg-white p-4">
              {url ? (
                <QRCodeSVG
                  value={url}
                  size={168}
                  bgColor="#FFFFFF"
                  fgColor="#141210"
                  level="M"
                />
              ) : (
                <Skeleton className="h-[168px] w-[168px]" />
              )}
            </div>
            <p className="mt-4 text-lg font-semibold text-ink-950">
              {shop?.name ?? "Your shop"}
            </p>
            <p className="mt-0.5 text-xs text-ink-500">Scan to book your next cut</p>
            <p className="mt-2 break-all font-mono text-[10px] text-ink-400">
              {url.replace(/^https?:\/\//, "")}
            </p>
            <div className="mt-4 flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                Print
              </Button>
              <Button variant="secondary" size="sm" onClick={() => copy(url, "Link")}>
                <CopyIcon size={14} /> Copy
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
