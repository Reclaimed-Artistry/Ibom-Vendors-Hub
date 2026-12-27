"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { resendSignupOtpAction, verifySignupOtpAction, type ActionState } from "@/app/actions/auth";
import { Alert, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import {
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  isValidOtpFormat,
} from "@/lib/otp-config";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;
const initial: ActionState = {};

/**
 * The second half of a non-Google sign-up.
 *
 * Rendered only after the account row exists and a code is on its way. Nothing
 * here decides whether the person gets in — the code is compared on the server
 * against a hash, and the session cookie is written there. This component's job
 * is to collect six digits and to be honest about the cooldown.
 */
export function SignupOtpForm({
  maskedEmail,
  name,
  devCode,
}: {
  maskedEmail: string;
  name: string;
  devCode?: string;
}) {
  const [verifyState, verify, verifying] = useActionState<ActionState, FormData>(
    verifySignupOtpAction as Action,
    initial,
  );
  const [resendState, resend, resending] = useActionState<ActionState, FormData>(
    resendSignupOtpAction as Action,
    initial,
  );
  const [code, setCode] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(OTP_RESEND_COOLDOWN_SECONDS);
  const codeInput = useRef<HTMLInputElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const busy = verifying || resending;

  useEffect(() => {
    codeInput.current?.focus();
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  // A successful resend restarts the cooldown; the server enforces the same
  // window, so this only stops the button lying about when it becomes available.
  useEffect(() => {
    if (resendState.message) setSecondsLeft(OTP_RESEND_COOLDOWN_SECONDS);
  }, [resendState]);

  useEffect(() => {
    if (verifyState.error || resendState.error) feedback.current?.focus();
  }, [verifyState, resendState]);

  const error = verifyState.error ?? resendState.error;
  const message = verifyState.message ?? resendState.message;
  const shownCode = verifyState.otpCode ?? resendState.otpCode ?? devCode;
  const sessionExpired = Boolean(error && /sign in with your password/i.test(error));

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 p-3.5">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <p className="text-xs leading-5 text-ink-700">
          We sent a {OTP_LENGTH}-digit code to <span className="font-semibold">{maskedEmail}</span>
          {name ? `, ${name.split(" ")[0]}` : ""}. Enter it below to confirm the address is yours and
          open your account.
        </p>
      </div>

      <div
        ref={feedback}
        tabIndex={-1}
        className={error || message ? "space-y-3 outline-none" : undefined}
      >
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {message && !error ? <Alert tone="success">{message}</Alert> : null}
      </div>

      {shownCode ? (
        <Alert tone="warning" title="No email provider on this deployment">
          <p>
            Your code is <span className="font-mono font-semibold tracking-widest">{shownCode}</span>. This is
            shown only when the deployment has no mail provider configured, so a local sign-up is still
            possible to complete.
          </p>
        </Alert>
      ) : null}

      <form action={verify} className="space-y-4">
        <Field
          label="Verification code"
          htmlFor="code"
          hint={`The code expires in 10 minutes, and you have ${OTP_MAX_ATTEMPTS} attempts before it is cancelled.`}
          required
        >
          <input
            ref={codeInput}
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={OTP_LENGTH}
            pattern={`\\d{${OTP_LENGTH}`}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH))}
            className="input text-center font-mono text-2xl font-semibold tracking-[0.4em]"
            placeholder="••••••"
            aria-describedby="code-hint"
            required
          />
        </Field>
        <SubmitButton className="w-full" pendingLabel="Verifying…" disabled={!isValidOtpFormat(code)}>
          <KeyRound className="size-4" /> Verify and continue
        </SubmitButton>
      </form>

      <form action={resend} className="space-y-3">
        <input type="hidden" name="resend" value="1" />
        <SubmitButton
          variant="secondary"
          className="w-full"
          pendingLabel="Sending…"
          disabled={busy || secondsLeft > 0}
        >
          {secondsLeft > 0 ? `Resend code in ${secondsLeft}s` : "Resend code"}
        </SubmitButton>
        <p className="text-center text-xs leading-5 text-ink-500">
          {sessionExpired ? (
            <Link href="/login" className="font-semibold text-brand-800 underline">
              Sign in with your password instead
            </Link>
          ) : (
            <>
              Code not there? Check your spam folder, or write to{" "}
              <a href="mailto:support@ibomvendorshub.com" className="font-semibold text-brand-800 underline">
                support@ibomvendorshub.com
              </a>
              .
            </>
          )}
        </p>
      </form>
    </div>
  );
}
