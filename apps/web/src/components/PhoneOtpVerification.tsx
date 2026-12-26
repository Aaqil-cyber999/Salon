import { useEffect, useRef, useState } from "react";
import { normalizeSriLankanPhone } from "@barberbook/shared";
import { ApiError } from "../lib/api";
import { publicApi } from "../lib/public-api";
import { useI18n } from "../lib/i18n";
import { Button, Sheet } from "./ui";

const EMPTY_DIGITS = ["", "", "", "", "", ""];

function AnimatedGreenTick({ size = 24 }: { size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="bb-tick-pop inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200 dark:ring-emerald-500/30"
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path className="bb-tick-draw" d="M5 13l4 4L19 7" />
      </svg>
    </span>
  );
}

export function PhoneOtpVerification({
  phone,
  purpose,
  verifiedToken,
  onVerified,
}: {
  phone: string;
  purpose: "booking" | "lookup";
  verifiedToken: string | null;
  onVerified: (token: string | null) => void;
}) {
  const { t } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);
  const [otpToken, setOtpToken] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(EMPTY_DIGITS);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [justVerified, setJustVerified] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const lastSubmittedRef = useRef<string>("");

  const normalized = normalizeSriLankanPhone(phone);

  /* Any edit to the phone number invalidates the prior OTP verification. */
  useEffect(() => {
    setModalOpen(false);
    setOtpToken(null);
    setDigits(EMPTY_DIGITS);
    setDevCode(null);
    setJustVerified(false);
    setError(null);
    lastSubmittedRef.current = "";
    onVerified(null);
  }, [normalized]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!modalOpen) return;
    const timer = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [modalOpen]);

  async function handleSend() {
    if (!normalized || sending) return;
    setError(null);
    setSending(true);
    try {
      const result = await publicApi.sendOtp(normalized, purpose);
      setOtpToken(result.otpToken);
      setDevCode(result.devCode ?? null);
      setDigits(EMPTY_DIGITS);
      setJustVerified(false);
      lastSubmittedRef.current = "";
      setCooldown(30);
      setModalOpen(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : t("Could not send verification code. Please try again."),
      );
    } finally {
      setSending(false);
    }
  }

  async function verifyCode(code: string) {
    if (!otpToken || verifying || justVerified) return;
    if (!/^\d{6}$/.test(code)) return;
    setError(null);
    setVerifying(true);
    try {
      const result = await publicApi.verifyOtp(otpToken, code, purpose);
      setJustVerified(true);
      onVerified(result.phoneVerifiedToken);
      window.setTimeout(() => {
        setModalOpen(false);
        setOtpToken(null);
        setDevCode(null);
        setJustVerified(false);
      }, 1150);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : t("Could not verify code. Please try again."),
      );
    } finally {
      setVerifying(false);
    }
  }

  function updateDigits(next: string[]) {
    setDigits(next);
    const joined = next.join("");
    if (joined.length === 6 && /^\d{6}$/.test(joined)) {
      if (lastSubmittedRef.current !== joined) {
        lastSubmittedRef.current = joined;
        void verifyCode(joined);
      }
    } else {
      lastSubmittedRef.current = "";
    }
  }

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      updateDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      for (let offset = 0; offset < 6 - index && offset < cleaned.length; offset += 1) {
        next[index + offset] = cleaned[offset]!;
      }
      updateDigits(next);
      const focusIdx = Math.min(5, index + cleaned.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    updateDigits(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      updateDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    const next = EMPTY_DIGITS.map((_, i) => pasted[i] ?? "");
    updateDigits(next);
    const focusIdx = Math.min(5, pasted.length);
    inputRefs.current[focusIdx]?.focus();
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200/80 bg-ink-50/40 p-3">
        <p className="text-xs font-medium text-ink-700">
          {verifiedToken
            ? t("Phone number verified")
            : t("Verify your phone number with an OTP")}
        </p>
        {verifiedToken ? (
          <button
            type="button"
            onClick={() => onVerified(null)}
            title={t("Click to re-verify")}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition duration-500 hover:bg-emerald-700"
          >
            <AnimatedGreenTick size={18} />
            <span>{t("Verified")}</span>
          </button>
        ) : (
          <Button
            type="button"
            variant="accent"
            size="sm"
            loading={sending}
            disabled={!normalized}
            onClick={() => void handleSend()}
          >
            {t("Verify")}
          </Button>
        )}
      </div>
      {error && !modalOpen ? (
        <p className="text-xs text-danger-600">{error}</p>
      ) : null}

      <Sheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t("Enter verification code")}
        description={normalized ? t("Sent to {phone}", { phone: normalized }) : undefined}
        variant="dialog"
        size="sm"
      >
        <div className="space-y-4">
          {devCode ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-center text-xs text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">
              Dev mode (no SMS key set): OTP is{" "}
              <strong className="font-mono text-sm">{devCode}</strong>
            </p>
          ) : null}

          {justVerified ? (
            <div className="flex flex-col items-center gap-3 py-4">
              <AnimatedGreenTick size={52} />
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                {t("Phone number verified")}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-6 gap-2">
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={1}
                    value={digit}
                    disabled={verifying}
                    onChange={(event) => handleDigitChange(index, event.target.value)}
                    onKeyDown={(event) => handleKeyDown(index, event)}
                    onPaste={handlePaste}
                    aria-label={t("OTP digit {n}", { n: index + 1 })}
                    className="h-12 w-full rounded-xl border border-ink-300 bg-paper text-center font-mono text-lg font-semibold text-ink-950 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
                  />
                ))}
              </div>

              {verifying ? (
                <p className="text-center text-xs font-medium text-ink-500">
                  {t("Verifying...")}
                </p>
              ) : null}

              {error ? (
                <p className="text-center text-xs font-medium text-danger-600">
                  {error}
                </p>
              ) : null}

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={cooldown > 0 || sending}
                  onClick={() => void handleSend()}
                  className="text-xs font-semibold text-ink-700 underline underline-offset-2 hover:text-ink-950 disabled:text-ink-400 disabled:no-underline"
                >
                  {cooldown > 0
                    ? t("Resend in {seconds}s", { seconds: cooldown })
                    : t("Resend OTP")}
                </button>
                <span className="text-[11px] text-ink-400">
                  {t("Verifies automatically")}
                </span>
              </div>
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}
