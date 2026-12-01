import type { ReactNode } from "react";

export function FormField({
  label,
  error,
  children,
  className = "",
}: {
  label: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="text-sm font-semibold text-[#2E324D]">{label}</label>
      <div className="mt-1.5">{children}</div>
      {error && <p className="text-xs text-[#EC3338] mt-1">{error}</p>}
    </div>
  );
}
