"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { countdownLabel, countdownParts } from "@/lib/loan-schedule";

/**
 * Live countdown to a loan instalment's due date.
 *
 * Three constraints shape this component:
 *
 * 1. **The server render must be meaningful on its own.** JavaScript may be
 *    disabled, may fail to hydrate, or may be a crawler. The unmounted render
 *    therefore shows the whole-day label ("29 days left", "4 days overdue")
 *    rather than a clock, and that label is the accessible name at all times.
 *    The ticking `29d 15h 04m 33s` is decoration layered on top and is hidden
 *    from assistive technology.
 *
 * 2. **No hydration mismatch.** `nowMs` is passed in from the server render, so
 *    the first client paint computes exactly the same label as the HTML it is
 *    replacing. The clock only starts after mount.
 *
 * 3. **A settled instalment runs no timer.** Paid rows render a static badge and
 *    never subscribe to an interval, so a loan page with eleven paid
 *    instalments does not keep eleven timers alive.
 *
 * The due date is a calendar day and is counted down to the *end* of that day
 * in UTC — see `countdownParts`. An instalment due on 30 December is not
 * overdue at 09:00 on 30 December.
 */
export interface LoanRepaymentCountdownProps {
  /** `yyyy-mm-dd` due date for this instalment. */
  dueDate: string;
  /** Instant the server rendered at, so the first client paint matches it. */
  nowMs: number;
  /** Settled instalments show a paid badge and run no timer. */
  paid?: boolean;
  /** `row` is the compact inline form used inside a schedule table. */
  variant?: "row" | "panel";
  className?: string;
}

function pad2(value: number) {
  return String(Math.max(0, value)).padStart(2, "0");
}

export function LoanRepaymentCountdown({
  dueDate,
  nowMs,
  paid = false,
  variant = "row",
  className = "",
}: LoanRepaymentCountdownProps) {
  const [mounted, setMounted] = useState(false);
  const [clock, setClock] = useState<number>(nowMs);

  useEffect(() => {
    if (paid) return;
    setMounted(true);
    setClock(Date.now());
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [paid]);

  if (paid) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ${className}`}
      >
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        Paid
      </span>
    );
  }

  const parts = countdownParts(mounted ? clock : nowMs, dueDate);
  const label = countdownLabel(parts, dueDate);
  const isPanel = variant === "panel";

  const tone = parts.overdue
    ? "border-red-200 bg-red-50 text-red-800"
    : parts.calendarDays <= 3
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : "border-ink-200 bg-ink-50 text-ink-700";

  const Icon = parts.overdue ? AlertTriangle : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold tabular-nums ${tone} ${
        isPanel ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"
      } ${className}`}
    >
      <Icon className={isPanel ? "size-4 shrink-0" : "size-3.5 shrink-0"} aria-hidden="true" />
      {mounted ? (
        <>
          {/* The clock ticks every second, which would make an aria-live region
              unreadable, so it is hidden and the day label carries the meaning.
              "overdue" is spelled out rather than left to the red colour and the
              icon: a bare 04d 12h 33m could be read either way. */}
          <span aria-hidden="true">
            {pad2(parts.days)}d {pad2(parts.hours)}h {pad2(parts.minutes)}m {pad2(parts.seconds)}s
            {parts.overdue ? " overdue" : ""}
          </span>
          <span className="sr-only">{label}</span>
        </>
      ) : (
        <span>{label}</span>
      )}
    </span>
  );
}
