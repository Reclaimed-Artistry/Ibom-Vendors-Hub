"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Sparkles, X } from "lucide-react";
import { TARGET_STORE_DESCRIPTION_WORDS } from "@/lib/content-quality";

/**
 * Guided storefront description builder.
 *
 * AdSense returned "Low value content" for ibomvendorshub.com. Every one of the
 * 28 live storefronts describes itself in 22-617 characters, and the platform
 * holds almost no other facts about them: delivery_areas is empty for all 28,
 * prep_time_minutes is the default for 27, and 27 of 28 have no reviews. There
 * is therefore nothing to expand into.
 *
 * Writing 300-word descriptions on the vendors' behalf would mean inventing
 * claims about real, named businesses - their materials, experience, coverage
 * and quality - published where buyers spend money. That is misrepresentation,
 * which is a worse AdSense policy problem than the one being fixed, and bulk
 * generated profiles are what Google's spam policies call scaled content abuse.
 *
 * So the words come from the merchant. This asks the questions whose answers
 * make a real description, composes the merchant's own replies into readable
 * prose, and shows progress against the target length. Nothing is invented: the
 * connective sentences use only the store name, city and categories the platform
 * already verified, and any answer left blank is simply omitted.
 */

interface BuilderQuestion {
  key: string;
  label: string;
  hint: string;
  placeholder: string;
  /** Roughly how many words a good answer contributes, for the progress meter. */
  weight: number;
}

const QUESTIONS: BuilderQuestion[] = [
  {
    key: "offering",
    label: "What do you sell or offer?",
    hint: "Name your main items or services in your own words. Be specific - buyers search for specifics.",
    placeholder: "e.g. I sew ladies' nightwear and pyjamas in cotton and satin, sizes S to XXL.",
    weight: 45,
  },
  {
    key: "difference",
    label: "What makes yours different from others in your area?",
    hint: "Where your goods come from, what you make yourself, brands you stock, or how you work. Only say what is true.",
    placeholder: "e.g. Everything is cut and sewn by me in Uyo, not imported, and I use fabric the buyer chooses.",
    weight: 55,
  },
  {
    key: "customers",
    label: "Who do you usually serve, and for what?",
    hint: "The kinds of buyers and occasions you most often handle.",
    placeholder: "e.g. Mostly women in Uyo and Ikot Ekpene buying for everyday wear, plus bulk orders for boutiques.",
    weight: 45,
  },
  {
    key: "fulfilment",
    label: "Is it ready stock or made to order, and how long does it take?",
    hint: "Say how long preparation takes. Made-to-order buyers need this before they pay.",
    placeholder: "e.g. Ready sizes ship the same day. Custom sizes take 4 to 7 working days from measurement.",
    weight: 45,
  },
  {
    key: "delivery",
    label: "Which areas do you deliver to, and what does it cost?",
    hint: "Name the towns or LGAs you actually cover. If you only deliver within Uyo, say so.",
    placeholder: "e.g. I dispatch within Uyo for ₦1,500 and send to Ikot Ekpene, Eket and Oron by park courier.",
    weight: 50,
  },
  {
    key: "pickup",
    label: "Can buyers collect in person? Where and when?",
    hint: "Your shop area or landmark and the hours you are open. Leave blank if pickup is not available.",
    placeholder: "e.g. Pickup is free at my shop at Mberebe junction by Aka Etinan, Monday to Saturday 9am to 6pm.",
    weight: 40,
  },
  {
    key: "beforeOrdering",
    label: "What should a first-time buyer know before ordering?",
    hint: "Sizing, measurements, deposits, minimum orders, care instructions - whatever prevents a problem.",
    placeholder: "e.g. Send your bust, waist and hip measurements with the order. I confirm the fit before sewing.",
    weight: 50,
  },
  {
    key: "extra",
    label: "Anything else buyers should ask you about?",
    hint: "Optional. Wholesale, bespoke work, bookings, or how to reach you with a question.",
    placeholder: "e.g. I take wholesale orders of 10 pieces and above, and I make gele on request.",
    weight: 35,
  },
];

interface StoreDescriptionBuilderProps {
  storeName: string;
  city: string;
  state: string;
  /** Names of the categories this storefront has actually chosen. */
  categoryNames: string[];
  onApply: (description: string) => void;
}

/** Trims an answer, collapses its whitespace and gives it one terminal full stop. */
function sentence(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** Joins the answers the merchant gave, in order, skipping anything left blank. */
export function composeDescription(
  answers: Record<string, string>,
  context: { storeName: string; city: string; state: string; categoryNames: string[] },
): string {
  const said = (key: string) => sentence(answers[key] ?? "");
  const paragraphs: string[] = [];

  const opening = [
    `${context.storeName} is a storefront on Ibom Vendors Hub in ${context.city || "Akwa Ibom"}, ${context.state || "Akwa Ibom State"}.`,
    context.categoryNames.length > 0
      ? `It is listed under ${context.categoryNames.join(", ")}.`
      : "",
    said("offering"),
  ]
    .filter(Boolean)
    .join(" ");
  paragraphs.push(opening);

  for (const key of ["difference", "customers", "fulfilment", "delivery", "pickup", "beforeOrdering", "extra"]) {
    const value = said(key);
    if (value) paragraphs.push(value);
  }

  return paragraphs.filter((paragraph) => paragraph.trim().length > 0).join("\n\n");
}

export function countWords(text: string): number {
  return text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean).length;
}

export function StoreDescriptionBuilder({
  storeName,
  city,
  state,
  categoryNames,
  onApply,
}: StoreDescriptionBuilderProps) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [applied, setApplied] = useState(false);

  const composed = composeDescription(answers, { storeName, city, state, categoryNames });
  const composedWords = countWords(composed);
  const answered = QUESTIONS.filter((question) => (answers[question.key] ?? "").trim().length > 0);
  const progress = Math.min(100, Math.round((composedWords / TARGET_STORE_DESCRIPTION_WORDS) * 100));
  const remaining = Math.max(0, TARGET_STORE_DESCRIPTION_WORDS - composedWords);

  function apply() {
    if (composedWords === 0) return;
    onApply(composed);
    setApplied(true);
    setOpen(false);
  }

  if (!open) {
    return (
      <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-brand-900">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <span>
              <strong>Answer {QUESTIONS.length} questions about your business</strong> and this builds a full
              description from your own words. Stores that explain themselves properly get found in Google
              search and win more orders.
            </span>
          </p>
          <button type="button" className="btn-secondary shrink-0 text-xs" onClick={() => { setOpen(true); setApplied(false); }}>
            {applied ? "Edit my answers" : "Build my description"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-brand-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold text-ink-900">
            <Sparkles className="size-4 text-brand-700" />
            Build your business description
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-500">
            Answer in your own words. Only what you write is used — anything you leave blank is skipped, and
            you can edit the result afterwards. Aim for about {TARGET_STORE_DESCRIPTION_WORDS} words.
          </p>
        </div>
        <button type="button" className="shrink-0 rounded-lg p-1 text-ink-400 hover:bg-ink-100" onClick={() => setOpen(false)} aria-label="Close description builder">
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between text-[11px] font-semibold text-ink-600">
          <span>{answered.length} of {QUESTIONS.length} answered</span>
          <span>{composedWords} words{remaining > 0 ? ` · about ${remaining} to go` : " · target reached"}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
          <div
            className={`h-full rounded-full transition-all ${progress >= 100 ? "bg-emerald-500" : "bg-brand-600"}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <ol className="mt-4 space-y-3">
        {QUESTIONS.map((question, index) => {
          const done = (answers[question.key] ?? "").trim().length > 0;
          return (
            <li key={question.key} className="rounded-xl border border-ink-100 p-3">
              <label className="flex items-start gap-2 text-xs font-bold text-ink-900" htmlFor={`builder-${question.key}`}>
                {done ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 size-3.5 shrink-0 text-ink-300" />}
                <span>{index + 1}. {question.label}</span>
              </label>
              <p className="mt-1 pl-6 text-[11px] leading-relaxed text-ink-500">{question.hint}</p>
              <textarea
                id={`builder-${question.key}`}
                rows={2}
                className="textarea mt-2 text-xs"
                placeholder={question.placeholder}
                maxLength={1200}
                value={answers[question.key] ?? ""}
                onChange={(event) => {
                  setAnswers((current) => ({ ...current, [question.key]: event.target.value }));
                  setApplied(false);
                }}
              />
            </li>
          );
        })}
      </ol>

      {composedWords > 0 ? (
        <div className="mt-4 rounded-xl bg-ink-50 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">Preview — {composedWords} words</p>
          <div className="mt-2 space-y-2">
            {composed.split("\n\n").map((paragraph) => (
              <p key={paragraph.slice(0, 32)} className="whitespace-pre-line text-xs leading-relaxed text-ink-700">{paragraph}</p>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary text-xs" onClick={apply} disabled={composedWords === 0}>
          Put this in my description
        </button>
        <button type="button" className="btn-ghost text-xs" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <span className="text-[11px] text-ink-400">
          Nothing is saved until you press <span className="font-semibold">Save store profile</span> below.
        </span>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-ink-400">
        Also worth filling in: your <span className="font-semibold">Delivery areas</span> and{" "}
        <span className="font-semibold">Preparation time</span> fields below, since buyers and search results
        both use them.
      </p>
    </div>
  );
}
