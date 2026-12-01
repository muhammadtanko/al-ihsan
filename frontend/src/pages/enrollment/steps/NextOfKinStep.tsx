import { FormField } from "../FormField";
import type { NextOfKinInfo } from "../types";

export function NextOfKinStep({
  value,
  onChange,
  errors,
}: {
  value: NextOfKinInfo;
  onChange: (patch: Partial<NextOfKinInfo>) => void;
  errors: Partial<Record<keyof NextOfKinInfo, string>>;
}) {
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-[#2E324D]">Next of Kin Information</h2>
      <p className="text-sm text-gray-500">Who should we contact in an emergency?</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Full Name *" error={errors.fullName} className="sm:col-span-2">
          <input
            className="input"
            value={value.fullName}
            onChange={(e) => onChange({ fullName: e.target.value })}
            placeholder="e.g. Fatima Bello"
          />
        </FormField>
        <FormField label="Relationship *" error={errors.relationship}>
          <select
            className="input"
            value={value.relationship}
            onChange={(e) => onChange({ relationship: e.target.value as NextOfKinInfo["relationship"] })}
          >
            <option value="">Select relationship</option>
            <option value="Spouse">Spouse</option>
            <option value="Parent">Parent</option>
            <option value="Sibling">Sibling</option>
            <option value="Child">Child</option>
            <option value="Other">Other</option>
          </select>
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
      </div>
    </div>
  );
}
