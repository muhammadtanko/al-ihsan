import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { Tone } from "../data/utils";

// Four small L-shaped brackets at the corners of a bordered container — the
// signature "blueprint" decoration used throughout the prototype's cards,
// dialogs and primary buttons.
export function Corners({ className = "" }: { className?: string }) {
  return (
    <span className={`text-[#2E324D]/50 ${className}`}>
      <i className="console-corner tl" />
      <i className="console-corner tr" />
      <i className="console-corner bl" />
      <i className="console-corner br" />
    </span>
  );
}

export function Panel({
  children,
  className = "",
  as: As = "div",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section";
} & Record<string, unknown>) {
  return (
    <As className={`relative border border-[#2E324D]/15 bg-white ${className}`} {...rest}>
      <Corners />
      {children}
    </As>
  );
}

const TONE_CLASSES: Record<Tone, string> = {
  accent: "bg-[#A8D235]/15 text-[#5d7416]",
  "accent-2": "bg-[#2E324D]/10 text-[#2E324D]",
  neutral: "bg-gray-100 text-gray-700",
  outline: "border border-[#A8D235] text-[#5d7416]",
  // Status colours — see Tone in data/utils.ts for what each one means.
  success: "bg-green-100 text-green-800",
  info: "bg-blue-100 text-blue-800",
  warning: "bg-amber-100 text-amber-800",
  orange: "bg-orange-100 text-orange-800",
  danger: "bg-red-100 text-red-700",
  teal: "bg-teal-100 text-teal-800",
};

export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium tracking-wide ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  );
}

// Colour tells the person what a button does:
//   primary (green)  create, submit, approve, confirm
//   danger  (red)    reject, disable, anything destructive
//   info    (blue)   start or open a review
//   teal             record a payment (matches the Paid status)
//   secondary / ghost  everything else
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "info" | "teal";

// `loading` shows a spinner and blocks further clicks while the action is in flight.
export function Button({
  variant = "secondary",
  className = "",
  children,
  loading = false,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; loading?: boolean }) {
  const base = "inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
  const variants = {
    primary: "relative bg-[#A8D235] text-[#2E324D] border border-[#A8D235] hover:bg-[#92bb2d]",
    secondary: "border border-[#2E324D]/20 bg-[#2E324D]/[0.07] text-[#2E324D] hover:bg-[#2E324D]/15",
    ghost: "text-[#5d7416] bg-[#A8D235]/20 hover:bg-[#A8D235]/35 border border-transparent",
    danger: "relative bg-[#EC3338] text-white border border-[#EC3338] hover:bg-[#d62d32]",
    info: "relative bg-blue-600 text-white border border-blue-600 hover:bg-blue-700",
    teal: "relative bg-teal-600 text-white border border-teal-600 hover:bg-teal-700",
  };
  return (
    <button className={`${base} ${variants[variant]} ${className}`} disabled={disabled || loading} aria-busy={loading} {...props}>
      {variant === "primary" && <Corners className="text-[#2E324D]/40" />}
      {(variant === "danger" || variant === "info" || variant === "teal") && <Corners className="text-white/50" />}
      {loading && <Loader2 size={15} className="animate-spin shrink-0" aria-hidden />}
      {children}
    </button>
  );
}

// `required` adds the red asterisk; `error` shows what is wrong in red under the field.
export function Field({
  label,
  hint,
  children,
  className = "",
  required = false,
  error,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  required?: boolean;
  error?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${className}`}>
      <span className="text-[13px] font-medium text-[#2E324D]">
        {label}
        {required && (
          <span className="text-[#EC3338] ml-0.5" aria-hidden>
            *
          </span>
        )}
      </span>
      {children}
      {error ? (
        <span role="alert" className="text-[11px] font-medium text-[#EC3338]">
          {error}
        </span>
      ) : (
        hint && <span className="text-[11px] text-gray-500">{hint}</span>
      )}
    </label>
  );
}

// Colour cues for forms: fields look ordinary until the person tries to submit; then
// each field with a problem (e.g. a required one left empty) turns red.
const fieldBase = "w-full border px-3 py-2 text-sm text-[#2E324D] outline-none focus:ring-1";
const fieldOk = "border-[#2E324D]/20 bg-white focus:border-[#A8D235] focus:ring-[#A8D235]";
const fieldInvalid = "border-[#EC3338] bg-red-50 focus:border-[#EC3338] focus:ring-[#EC3338]";

const fieldClasses = ({ invalid }: { invalid?: boolean }) => `${fieldBase} ${invalid ? fieldInvalid : fieldOk}`;

type FieldState = { invalid?: boolean };

export function Input({ invalid, ...props }: InputHTMLAttributes<HTMLInputElement> & FieldState) {
  return (
    <input
      {...props}
      aria-invalid={invalid || undefined}
      className={`${fieldClasses({ invalid })} ${props.className ?? ""}`}
    />
  );
}
export function Textarea({ invalid, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldState) {
  return (
    <textarea
      {...props}
      aria-invalid={invalid || undefined}
      className={`${fieldClasses({ invalid })} min-h-[72px] resize-y ${props.className ?? ""}`}
    />
  );
}
export function Select({ invalid, ...props }: SelectHTMLAttributes<HTMLSelectElement> & FieldState) {
  return (
    <select
      {...props}
      aria-invalid={invalid || undefined}
      className={`${fieldClasses({ invalid })} ${props.className ?? ""}`}
    />
  );
}

export function ModuleHeader({
  n,
  title,
  description,
  action,
}: {
  n: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-4 flex-wrap">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5d7416]">
          Module {n}
        </div>
        <h1 className="text-2xl mt-0.5 mb-1 text-[#2E324D]">{title}</h1>
        <p className="text-[13px] text-gray-500 max-w-2xl">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">{children}</table>
    </div>
  );
}

export function Th({ children, right = false }: { children: ReactNode; right?: boolean }) {
  return (
    <th
      scope="col"
      className={`border-b border-[#2E324D]/15 py-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 ${right ? "text-right" : "text-left"}`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  right = false,
  mono = false,
  className = "",
}: {
  children: ReactNode;
  right?: boolean;
  mono?: boolean;
  className?: string;
}) {
  return (
    <td
      className={`py-2.5 px-2 align-top ${right ? "text-right" : "text-left"} ${mono ? "font-mono text-xs" : ""} ${className}`}
    >
      {children}
    </td>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-8 text-center text-sm text-gray-400">
        {children}
      </td>
    </tr>
  );
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-0.5">{children}</div>;
}

export function Modal({
  open,
  onClose,
  width = "620px",
  children,
}: {
  open: boolean;
  onClose: () => void;
  width?: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        style={{ width: `min(${width}, 96vw)` }}
        className="relative max-h-[92vh] overflow-y-auto border border-[#2E324D]/20 bg-white p-6 shadow-xl"
      >
        <Corners />
        {children}
      </div>
    </div>
  );
}

export function DialogTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-xl text-[#2E324D] mb-2">{children}</h2>;
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2 mt-4">{children}</div>;
}
