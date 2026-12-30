"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { joinWaitlist } from "@/app/volleytube/waitlist/actions";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Status = "idle" | "error" | "submitting" | "success";

/**
 * VolleyTube pre-launch email capture. Posts to the `joinWaitlist` server
 * action, which stores the address in the VolleyTube Supabase `waitlist` table.
 */
export function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("Hmm, that doesn't look like an email address.");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "submitting") return;

    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setError("Hmm, that doesn't look like an email address.");
      setStatus("error");
      return;
    }

    setStatus("submitting");
    // A dropped connection rejects instead of answering.
    const result = await joinWaitlist({ email: value, trap })
      .catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
    if (result.ok) {
      setStatus("success");
      // Counted once, only after the action confirmed the signup landed.
      // Silent without a measurement id, and it cannot throw into the state
      // set above.
      trackEvent("enquiry_submitted", {
        form: "volleytube_waitlist",
        site: window.location.hostname,
      });
    } else {
      setError(result.error);
      setStatus("error");
    }
  }

  if (status === "success") {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-md border border-[var(--color-line-soft)] bg-[#fcfafd] px-5 py-4"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--color-ink)]">
          <Check size={14} strokeWidth={2.25} className="text-[var(--color-ink)]" />
        </span>
        <p className="text-[0.95rem] font-light leading-snug text-[var(--color-ink)]">
          You&rsquo;re on the list. We&rsquo;ll email you the moment VolleyTube goes live.
        </p>
      </div>
    );
  }

  const invalid = status === "error";
  const submitting = status === "submitting";

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      {/* Honeypot — hidden from people, tempting to bots. A filled value
         makes the server action silently no-op. */}
      <input
        type="text"
        name="company"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={trap}
        onChange={(e) => setTrap(e.target.value)}
        className="absolute left-[-9999px] h-0 w-0 opacity-0"
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          aria-label="Email address"
          aria-invalid={invalid}
          aria-describedby="waitlist-hint"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === "error") setStatus("idle");
          }}
          className={cn(
            "h-12 w-full sm:flex-1 rounded-md border bg-[#fcfafd] px-4 text-[0.95rem] text-[var(--color-ink)] tracking-[0.01em] outline-none transition-colors placeholder:text-[var(--color-ink-faint)]",
            invalid
              ? "border-[var(--color-vt-red)]"
              : "border-[var(--color-line-soft)] focus:border-[var(--color-ink-soft)]",
          )}
        />
        <button
          type="submit"
          disabled={submitting}
          className="group inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-md border border-[var(--color-line)] px-6 text-[0.78rem] font-medium uppercase tracking-[0.16em] text-[var(--color-ink)] outline-offset-2 outline-[#927ba3] transition-[background,border,opacity] hover:bg-[#f6f2f8] focus-visible:bg-[#f6f2f8] focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ fontFamily: "var(--font-jetbrains), monospace" }}
        >
          {submitting ? "Joining" : "Join waitlist"}
          {!submitting && (
            <ArrowRight
              size={15}
              strokeWidth={1.75}
              className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
            />
          )}
        </button>
      </div>
      {invalid && (
        <p
          id="waitlist-hint"
          role="alert"
          className="text-[0.8rem] font-light tracking-[0.01em]"
          style={{ color: "var(--color-vt-red)" }}
        >
          {error}
        </p>
      )}
    </form>
  );
}
