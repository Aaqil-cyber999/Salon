import { useRef, type RefObject } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useActiveShopId } from "../../lib/shop";
import { useShopHome } from "../../lib/dashboard";
import { shopPublicUrl, shopWalkInUrl } from "../../lib/shop-link";
import { useToast } from "../../components/ui";
import { Button, Card, PageHeader, Skeleton } from "../../components/ui";
import {
  CopyIcon,
  DownloadIcon,
  QrIcon,
  ShareIcon,
  WhatsAppIcon,
} from "../../components/icons";

function saveBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export default function SharePage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const toast = useToast();
  const qrRef = useRef<SVGSVGElement>(null);
  const walkinQrRef = useRef<SVGSVGElement>(null);

  const shop = home.data?.shop;
  /* window.location.origin plus the configured base: a share link must keep
   * working when the app is hosted under a subpath such as /Salon/. */
  const url = shop
    ? shopPublicUrl(shop.slug, window.location.origin, import.meta.env.BASE_URL)
    : "";
  const walkinUrl = shop
    ? shopWalkInUrl(shop.slug, window.location.origin, import.meta.env.BASE_URL)
    : "";
  const message = shop
    ? `Book your next cut at ${shop.name}: ${url}`
    : "";
  const walkinMessage = shop
    ? `Join today's walk-in queue at ${shop.name}: ${walkinUrl}`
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

  async function share() {
    if (!shop || !url) return;
    const data = {
      title: shop.name,
      text: `Book your next cut at ${shop.name}`,
      url,
    };
    if (typeof navigator.share === "function") {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        /* Closing the share sheet is not an error; anything else falls back
         * to copying so the link still reaches the owner's clipboard. */
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    copy(url, "Link");
  }

  function qrMarkup(ref: RefObject<SVGSVGElement | null>): string | null {
    const svg = ref.current;
    if (!svg) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return new XMLSerializer().serializeToString(clone);
  }

  function downloadQrSvg(ref: RefObject<SVGSVGElement | null>, suffix: string) {
    const markup = qrMarkup(ref);
    if (!markup || !shop) return;
    saveBlob(
      new Blob([markup], { type: "image/svg+xml" }),
      `${shop.slug}-${suffix}-qr.svg`,
    );
    toast.push({ tone: "success", title: "QR code downloaded." });
  }

  async function downloadQrPng(
    ref: RefObject<SVGSVGElement | null>,
    suffix: string,
  ) {
    const markup = qrMarkup(ref);
    if (!markup || !shop) return;
    const size = 1024;
    const svgUrl = URL.createObjectURL(
      new Blob([markup], { type: "image/svg+xml" }),
    );
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("QR image failed to load."));
        image.src = svgUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is not available.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, size, size);
      context.drawImage(image, 0, 0, size, size);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("PNG encoding failed.");
      saveBlob(blob, `${shop.slug}-${suffix}-qr.png`);
      toast.push({ tone: "success", title: "QR code downloaded." });
    } catch {
      toast.push({
        tone: "error",
        title: "Could not download the QR code",
        description: "Try the SVG download instead.",
      });
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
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
            <Button variant="accent" onClick={() => void share()}>
              <ShareIcon size={15} /> Share page
            </Button>
            <Button variant="secondary" onClick={() => copy(url, "Link")}>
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
              <Button variant="ghost">Open page</Button>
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
                  ref={qrRef}
                  value={url}
                  size={168}
                  marginSize={4}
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
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                Print
              </Button>
              <Button variant="secondary" size="sm" onClick={() => void downloadQrPng(qrRef, "booking")}>
                <DownloadIcon size={14} /> PNG
              </Button>
              <Button variant="secondary" size="sm" onClick={() => downloadQrSvg(qrRef, "booking")}>
                <DownloadIcon size={14} /> SVG
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-4 p-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="shrink-0 self-center rounded-2xl border border-ink-100 bg-white p-4">
            {walkinUrl ? (
              <QRCodeSVG
                ref={walkinQrRef}
                value={walkinUrl}
                size={148}
                marginSize={4}
                bgColor="#FFFFFF"
                fgColor="#141210"
                level="M"
              />
            ) : (
              <Skeleton className="h-[148px] w-[148px]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
              <QrIcon size={14} /> Walk-in queue QR
            </p>
            <h2 className="mt-2 text-sm font-semibold text-ink-900">
              Keep this at the counter
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-500">
              Customers scan it to join today&apos;s live queue and get a W-###
              ticket. It appears on your Today screen instantly — no app or
              account needed. The public Live view only shows counts, never
              names or phone numbers.
            </p>
            <div className="mt-3 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
              <p className="break-all font-mono text-xs text-ink-700">
                {walkinUrl}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="accent"
                size="sm"
                onClick={() => copy(walkinUrl, "Walk-in link")}
              >
                <CopyIcon size={14} /> Copy link
              </Button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(walkinMessage)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="secondary" size="sm">
                  <WhatsAppIcon size={14} /> WhatsApp
                </Button>
              </a>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void downloadQrPng(walkinQrRef, "walkin")}
              >
                <DownloadIcon size={14} /> PNG
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadQrSvg(walkinQrRef, "walkin")}
              >
                <DownloadIcon size={14} /> SVG
              </Button>
              <a href={walkinUrl} target="_blank" rel="noreferrer">
                <Button variant="ghost" size="sm">
                  Open page
                </Button>
              </a>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
