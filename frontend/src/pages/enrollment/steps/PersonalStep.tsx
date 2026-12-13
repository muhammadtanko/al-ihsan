import { FormField } from "../FormField";
import { PhotoPicker } from "../PhotoPicker";
import type { PersonalInfo } from "../types";

export function PersonalStep({
  value,
  onChange,
  errors,
  photo,
  onPhotoChange,
}: {
  value: PersonalInfo;
  onChange: (patch: Partial<PersonalInfo>) => void;
  errors: Partial<Record<keyof PersonalInfo, string>>;
  photo: File | null;
  onPhotoChange: (photo: File | null) => void;
}) {
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-[#2E324D]">Personal Information</h2>
      <PhotoPicker file={photo} onChange={onPhotoChange} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="First Name *" error={errors.firstName}>
          <input
            className="input"
            value={value.firstName}
            onChange={(e) => onChange({ firstName: e.target.value })}
            placeholder="e.g. Amina"
          />
        </FormField>
        <FormField label="Last Name *" error={errors.lastName}>
          <input
            className="input"
            value={value.lastName}
            onChange={(e) => onChange({ lastName: e.target.value })}
            placeholder="e.g. Bello"
          />
        </FormField>
        <FormField label="Middle Name">
          <input
            className="input"
            value={value.middleName}
            onChange={(e) => onChange({ middleName: e.target.value })}
            placeholder="Optional"
          />
        </FormField>
        <FormField label="Date of Birth *" error={errors.dateOfBirth}>
          <input
            type="date"
            className="input"
            value={value.dateOfBirth}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => onChange({ dateOfBirth: e.target.value })}
          />
        </FormField>
        <FormField label="Gender *" error={errors.gender}>
          <select
            className="input"
            value={value.gender}
            onChange={(e) => onChange({ gender: e.target.value as PersonalInfo["gender"] })}
          >
            <option value="">Select gender</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>
        </FormField>
        <FormField label="Marital Status *" error={errors.maritalStatus}>
          <select
            className="input"
            value={value.maritalStatus}
            onChange={(e) => onChange({ maritalStatus: e.target.value as PersonalInfo["maritalStatus"] })}
          >
            <option value="">Select marital status</option>
            <option value="Single">Single</option>
            <option value="Married">Married</option>
            <option value="Divorced">Divorced</option>
            <option value="Widowed">Widowed</option>
          </select>
        </FormField>
        <FormField label="NIN (National Identification Number)" error={errors.nin} className="sm:col-span-2">
          <input
            className="input"
            inputMode="numeric"
            autoComplete="off"
            maxLength={11}
            value={value.nin}
            onChange={(e) => onChange({ nin: e.target.value.replace(/\D/g, "") })}
            placeholder="Optional — 11 digits"
          />
          <p className="text-xs text-gray-500 mt-1">Not required. If you have one, it helps us identify you.</p>
        </FormField>
      </div>
    </div>
  );
}
