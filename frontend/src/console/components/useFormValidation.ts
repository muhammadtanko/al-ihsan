import { useState } from "react";

type Errors = Record<string, string | undefined>;

// Form validation that stays out of the way: nothing is flagged while the person fills
// the form in, and everything wrong is revealed together when they press submit. After
// that, each field's message clears as soon as it is fixed. `rules` returns an error
// message per field name, or nothing when the field is fine.
export function useFormValidation(rules: () => Errors) {
  const [submitted, setSubmitted] = useState(false);

  const errors = Object.fromEntries(Object.entries(rules()).filter(([, message]) => !!message)) as Record<string, string>;

  return {
    errors,
    valid: Object.keys(errors).length === 0,
    // The message to show under a field right now (only after a failed submit).
    shown: (name: string): string | undefined => (submitted ? errors[name] : undefined),
    // Call when the person presses submit: reveals every problem, and says whether it is safe to go on.
    attempt: (): boolean => {
      setSubmitted(true);
      return Object.keys(errors).length === 0;
    },
    reset: () => setSubmitted(false),
  };
}

// Small checks the forms share.
export const required = (value: string | undefined | null, message: string): string | undefined =>
  value && value.trim() ? undefined : message;

export const minLength = (value: string, n: number, message: string): string | undefined =>
  value.trim().length >= n ? undefined : message;

// Optional phone: digits, spaces, + and -, 7–15 digits in all.
export const phoneProblem = (value: string): string | undefined => {
  if (!value.trim()) return undefined;
  const digits = value.replace(/\D/g, "");
  return /^[\d\s+\-()]+$/.test(value) && digits.length >= 7 && digits.length <= 15
    ? undefined
    : "Enter a valid phone number (7–15 digits).";
};
