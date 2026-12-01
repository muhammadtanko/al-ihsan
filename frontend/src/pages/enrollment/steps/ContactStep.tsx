import { KADUNA_LGAS } from "../data";
import { FormField } from "../FormField";
import type { ContactInfo } from "../types";

export function ContactStep({
  value,
  onChange,
  errors,
}: {
  value: ContactInfo;
  onChange: (patch: Partial<ContactInfo>) => void;
  errors: Partial<Record<keyof ContactInfo, string>>;
}) {
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-[#2E324D]">Contact Information</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Email Address *" error={errors.email}>
          <input
            type="email"
            className="input"
            value={value.email}
            onChange={(e) => onChange({ email: e.target.value })}
            placeholder="you@example.com"
          />
        </FormField>
        <FormField label="Phone Number *" error={errors.phone}>
          <input
            type="tel"
            className="input"
            value={value.phone}
            onChange={(e) => onChange({ phone: e.target.value })}
            placeholder="080X XXX XXXX"
          />
        </FormField>
        <FormField label="Residential Address *" error={errors.address} className="sm:col-span-2">
          <input
            className="input"
            value={value.address}
            onChange={(e) => onChange({ address: e.target.value })}
            placeholder="Street, city"
          />
        </FormField>
        <FormField label="Local Government Area (LGA) *" error={errors.lga}>
          <select className="input" value={value.lga} onChange={(e) => onChange({ lga: e.target.value })}>
            <option value="">Select LGA</option>
            {KADUNA_LGAS.map((lga) => (
              <option key={lga} value={lga}>
                {lga}
              </option>
            ))}
          </select>
        </FormField>
      </div>
    </div>
  );
}
