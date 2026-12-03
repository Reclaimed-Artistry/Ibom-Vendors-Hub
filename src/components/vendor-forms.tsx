"use client";

import { useActionState, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { KeyRound, Send } from "lucide-react";
import {
  bookingAction,
  createProductCategoryAction,
  purchaseSubscriptionAction,
  replyMessageAction,
  respondQuotationAction,
  respondReviewAction,
  vendorOrderAction,
  type VendorState,
} from "@/app/actions/vendor";
import { Alert, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function CategoryForm() {
  const [state, formAction] = useActionState<VendorState, FormData>(createProductCategoryAction, {});
  return (
    <form action={formAction} className="card-pad space-y-3">
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <Field label="Name" htmlFor="category-name" required>
        <input id="category-name" name="name" className="input" placeholder="e.g. Small chops" required maxLength={60} />
      </Field>
      <SubmitButton className="btn-primary w-full" pendingLabel="Adding…">Add category</SubmitButton>
    </form>
  );
}

export function OrderUpdateForm({
  orderId,
  actions,
  children,
}: {
  orderId: string;
  actions: Array<{ key: string; label: string }>;
  children?: ReactNode;
}) {
  const [state, formAction] = useActionState<VendorState, FormData>(vendorOrderAction, {});
  const [selectedAction, setSelectedAction] = useState(actions[0]?.key ?? "");

  useEffect(() => {
    if (actions.length > 0 && !actions.some((a) => a.key === selectedAction)) {
      setSelectedAction(actions[0].key);
    }
  }, [actions, selectedAction]);

  const requiresPin = selectedAction === "deliver" || selectedAction === "complete";
  const isDispatch = selectedAction === "dispatch";

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <Field label="Next step" htmlFor={`action-${orderId}`} required>
        <select
          id={`action-${orderId}`}
          name="action"
          className="select"
          required
          value={selectedAction}
          onChange={(e) => setSelectedAction(e.target.value)}
        >
          {actions.map((action) => (
            <option key={action.key} value={action.key}>{action.label}</option>
          ))}
        </select>
      </Field>

      {requiresPin ? (
        <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/60 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-900">
            <KeyRound className="size-4 text-brand-700" /> Customer 6-digit Delivery / Pickup PIN required
          </p>
          <p className="text-[11px] text-brand-800/90">
            Ask the customer for the 6-digit PIN shown on their order page when handing over the product. Entering a valid PIN completes delivery and releases your settlement funds.
          </p>
          <input
            name="deliveryPin"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            className="input bg-white font-mono text-lg tracking-[0.25em]"
            placeholder="000000"
            aria-label="Customer 6-digit Delivery PIN"
          />
        </div>
      ) : null}

      {isDispatch ? (
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
          <Field label="Dispatch rider name" htmlFor={`riderName-${orderId}`}>
            <input id={`riderName-${orderId}`} name="dispatchRiderName" className="input bg-white" placeholder="e.g. Aniekan Okon" />
          </Field>
          <Field label="Rider phone" htmlFor={`riderPhone-${orderId}`}>
            <input id={`riderPhone-${orderId}`} name="dispatchRiderPhone" className="input bg-white" placeholder="0803 000 0000" />
          </Field>
        </div>
      ) : null}

      {children}
      <Field label="Note to customer (optional)" htmlFor={`note-${orderId}`}>
        <textarea id={`note-${orderId}`} name="note" className="textarea" placeholder="Included in the customer's order timeline." />
      </Field>
      <SubmitButton className="btn-primary w-full" pendingLabel="Updating…">
        {requiresPin ? "Verify PIN & complete order" : "Update order"}
      </SubmitButton>
    </form>
  );
}

/**
 * Simplified fulfilment journey: Accept/Reject → "Is the product ready?"
 * (Yes: date/time + location · No: expected ready date) → verify the customer's
 * 6-digit PIN → done. Replaces the long chain of progress buttons.
 */
export function OrderFulfilmentFlow({
  orderId,
  stage,
  paid,
  fulfilmentType,
  defaultLocation,
}: {
  orderId: string;
  stage: "accept" | "prepare" | "verify";
  paid: boolean;
  fulfilmentType: string;
  defaultLocation: string;
}) {
  const [state, formAction] = useActionState<VendorState, FormData>(vendorOrderAction, {});
  const [choice, setChoice] = useState<"yes" | "no">("yes");
  const todayLagos = new Date(Date.now() + 3600000).toISOString().slice(0, 10);
  const locationLabel =
    fulfilmentType === "pickup" ? "Pickup location" : "Handover / dispatch location";
  const locationPlaceholder =
    fulfilmentType === "pickup"
      ? "e.g. 12 Oron Road, Uyo"
      : "e.g. Shop address where the rider collects";

  return (
    <div className="space-y-3">
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}

      {stage === "accept" ? (
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="orderId" value={orderId} />
          {paid ? (
            <SubmitButton
              className="w-full"
              name="action"
              value="accept"
              pendingLabel="Accepting…"
            >
              Accept order
            </SubmitButton>
          ) : (
            <p className="rounded-xl border border-ink-100 bg-ink-50 px-4 py-3 text-sm text-ink-600">
              Accept becomes available as soon as payment is confirmed. You can reject the order
              now if you cannot fulfil it.
            </p>
          )}
          <Field label="Note to customer (optional)" htmlFor={`accept-note-${orderId}`}>
            <textarea
              id={`accept-note-${orderId}`}
              name="note"
              className="textarea"
              placeholder="Shown on the customer's order timeline."
            />
          </Field>
          <SubmitButton
            variant="danger"
            className="w-full"
            name="action"
            value="reject"
            pendingLabel="Rejecting…"
          >
            Reject order
          </SubmitButton>
        </form>
      ) : null}

      {stage === "prepare" ? (
        <>
          <form action={formAction} className="space-y-3">
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="action" value={choice === "yes" ? "ready" : "eta"} />
            <fieldset className="grid grid-cols-2 gap-3">
              <legend className="sr-only">Is the product ready?</legend>
              {(["yes", "no"] as const).map((option) => (
                <label
                  key={option}
                  className={`cursor-pointer rounded-xl border-2 px-4 py-3 text-center text-sm font-semibold transition ${
                    choice === option
                      ? "border-brand-600 bg-brand-50 text-brand-900"
                      : "border-ink-200 bg-white text-ink-600 hover:border-ink-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="readyChoice"
                    value={option}
                    checked={choice === option}
                    onChange={() => setChoice(option)}
                    className="sr-only"
                  />
                  {option === "yes" ? "Yes, it's ready" : "Not yet"}
                </label>
              ))}
            </fieldset>

            {choice === "yes" ? (
              <>
                <Field
                  label={fulfilmentType === "pickup" ? "Pickup date & time" : "Ready date & time"}
                  htmlFor={`ready-when-${orderId}`}
                  required
                >
                  <input
                    id={`ready-when-${orderId}`}
                    name="eta"
                    type="datetime-local"
                    required
                    className="input"
                  />
                </Field>
                <Field label={locationLabel} htmlFor={`ready-where-${orderId}`} required>
                  <input
                    id={`ready-where-${orderId}`}
                    name="pickupLocation"
                    required
                    defaultValue={defaultLocation}
                    className="input"
                    placeholder={locationPlaceholder}
                  />
                </Field>
              </>
            ) : (
              <Field
                label="Expected ready date"
                htmlFor={`ready-eta-${orderId}`}
                required
                hint="The customer is emailed this date and sees it on their order page."
              >
                <input
                  id={`ready-eta-${orderId}`}
                  name="eta"
                  type="date"
                  required
                  min={todayLagos}
                  className="input"
                />
              </Field>
            )}

            <Field label="Note to customer (optional)" htmlFor={`prepare-note-${orderId}`}>
              <textarea
                id={`prepare-note-${orderId}`}
                name="note"
                className="textarea"
                placeholder="e.g. Fresh batch comes out in the morning."
              />
            </Field>
            <SubmitButton className="w-full" pendingLabel="Sending…">
              {choice === "yes" ? "Mark ready & share details" : "Send updated timeline"}
            </SubmitButton>
          </form>
          <form
            action={formAction}
            onSubmit={(event) => {
              if (!window.confirm("Cancel this order? The customer will be notified.")) {
                event.preventDefault();
              }
            }}
          >
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="action" value="cancel" />
            <SubmitButton variant="ghost" className="w-full" pendingLabel="Cancelling…">
              Cancel order
            </SubmitButton>
          </form>
        </>
      ) : null}

      {stage === "verify" ? (
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="action" value="complete" />
          <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/60 p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-900">
              <KeyRound className="size-4 text-brand-700" /> Customer 6-digit Delivery / Pickup PIN
              required
            </p>
            <p className="text-[11px] text-brand-800/90">
              Ask the customer for the 6-digit PIN shown on their order page when handing over the
              product. Entering a valid PIN completes the order and releases your settlement funds.
            </p>
            <input
              name="deliveryPin"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              className="input bg-white font-mono text-lg tracking-[0.25em]"
              placeholder="000000"
              aria-label="Customer 6-digit Delivery PIN"
            />
          </div>
          <Field label="Note to customer (optional)" htmlFor={`verify-note-${orderId}`}>
            <textarea
              id={`verify-note-${orderId}`}
              name="note"
              className="textarea"
              placeholder="Included in the customer's order timeline."
            />
          </Field>
          <SubmitButton className="w-full" pendingLabel="Verifying…">
            Verify PIN &amp; complete order
          </SubmitButton>
        </form>
      ) : null}
    </div>
  );
}

export function QuotationResponseForm({
  quotationId,
  suggestedAmount,
}: {
  quotationId: string;
  suggestedAmount: string;
}) {
  const [state, formAction] = useActionState<VendorState, FormData>(respondQuotationAction, {});
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="quotationId" value={quotationId} />
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Quoted amount (₦)" htmlFor={`amount-${quotationId}`} required>
          <input id={`amount-${quotationId}`} name="amount" type="number" min="0" step="0.01" className="input" defaultValue={suggestedAmount} required />
        </Field>
        <Field label="Valid for (days)" htmlFor={`valid-${quotationId}`}>
          <input id={`valid-${quotationId}`} name="validDays" type="number" min="1" max="90" className="input" defaultValue="7" />
        </Field>
      </div>
      <Field label="Message to customer" htmlFor={`qnote-${quotationId}`}>
        <textarea id={`qnote-${quotationId}`} name="note" className="textarea" placeholder="What the price includes, timelines, assumptions…" />
      </Field>
      <SubmitButton className="btn-primary" pendingLabel="Sending…">Send quotation</SubmitButton>
    </form>
  );
}

export function ReviewResponseForm({ reviewId }: { reviewId: string }) {
  const [state, formAction] = useActionState<VendorState, FormData>(respondReviewAction, {});
  return (
    <form action={formAction} className="mt-3 space-y-2">
      <input type="hidden" name="reviewId" value={reviewId} />
      {state.error ? <p className="error-text">{state.error}</p> : null}
      {state.message ? <p className="text-xs font-semibold text-brand-700">{state.message}</p> : null}
      <textarea
        name="response"
        className="textarea min-h-20"
        placeholder="Reply publicly to this review…"
        maxLength={1500}
        required
      />
      <SubmitButton className="btn-secondary btn-sm" pendingLabel="Publishing…">Publish reply</SubmitButton>
    </form>
  );
}

export function MessageReplyForm({ messageId }: { messageId: string }) {
  const [state, formAction] = useActionState<VendorState, FormData>(replyMessageAction, {});
  return (
    <form action={formAction} className="mt-3 space-y-2">
      <input type="hidden" name="messageId" value={messageId} />
      {state.error ? <p className="error-text">{state.error}</p> : null}
      {state.message ? <p className="text-xs font-semibold text-brand-700">{state.message}</p> : null}
      <textarea name="body" className="textarea min-h-24" placeholder="Write your reply…" required />
      <SubmitButton className="btn-secondary btn-sm" pendingLabel="Sending…">Send reply <Send className="size-3.5" /></SubmitButton>
    </form>
  );
}

export function BookingActionForm({ bookingId, status }: { bookingId: string; status: string }) {
  return (
    <form action={bookingAction} className="flex flex-wrap gap-2">
      <input type="hidden" name="bookingId" value={bookingId} />
      {status === "requested" || status === "pending" ? (
        <>
          <button type="submit" name="status" value="confirmed" className="btn btn-primary btn-sm">Confirm</button>
          <button type="submit" name="status" value="cancelled" className="btn btn-ghost btn-sm">Decline</button>
        </>
      ) : null}
      {status === "confirmed" ? (
        <>
          <button type="submit" name="status" value="completed" className="btn btn-secondary btn-sm">Mark completed</button>
          <button type="submit" name="status" value="no_show" className="btn btn-ghost btn-sm">No show</button>
          <button type="submit" name="status" value="cancelled" className="btn btn-ghost btn-sm">Cancel booking</button>
        </>
      ) : null}
    </form>
  );
}

export function SubscriptionPurchaseForm({ planId, label }: { planId: string; label: string }) {
  const [state, formAction] = useActionState<VendorState, FormData>(purchaseSubscriptionAction, {});
  useEffect(() => {
    if (state.redirectUrl) window.location.assign(state.redirectUrl);
  }, [state.redirectUrl]);
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="planId" value={planId} />
      {state.error ? <p className="error-text">{state.error}</p> : null}
      {state.message ? <p className="text-sm font-semibold text-brand-700">{state.message}</p> : null}
      <SubmitButton className="btn-primary w-full" pendingLabel="Starting…">{label}</SubmitButton>
    </form>
  );
}
