import { useEnrollmentFacilities, useHealthPlans } from "../api";
import { usePreview } from "../PhotoPicker";
import type { EnrollmentFormState } from "../types";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-gray-100 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="font-semibold text-[#2E324D] text-right">{value || "—"}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-bold uppercase tracking-wide text-[#5d7416] mb-1">{title}</h3>
      <div>{children}</div>
    </div>
  );
}

export function ReviewStep({ form }: { form: EnrollmentFormState }) {
  const { data: plans = [] } = useHealthPlans();
  const { data: facilities = [] } = useEnrollmentFacilities();
  const plan = plans.find((p) => p.id === form.planId);
  const facility = facilities.find((f) => f.id === form.facilityId);
  const { personal, contact, nextOfKin } = form;
  const photo = usePreview(form.photo);

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#2E324D]">Review &amp; Confirm</h2>
      <p className="text-sm text-gray-500">Check that everything below is correct before proceeding to payment.</p>

      <Section title="Personal">
        {photo && <img src={photo} alt="Your passport photo" className="w-20 h-20 rounded-lg object-cover border border-gray-200 my-2" />}
        <Row
          label="Full Name"
          value={[personal.firstName, personal.middleName, personal.lastName].filter(Boolean).join(" ")}
        />
        <Row label="Date of Birth" value={personal.dateOfBirth} />
        <Row label="Gender" value={personal.gender} />
        <Row label="Marital Status" value={personal.maritalStatus} />
        <Row label="NIN" value={personal.nin || "Not provided"} />
      </Section>

      <Section title="Contact">
        <Row label="Email" value={contact.email} />
        <Row label="Phone" value={contact.phone} />
        <Row label="Address" value={contact.address} />
        <Row label="LGA" value={contact.lga} />
      </Section>

      <Section title="Next of Kin">
        <Row label="Name" value={nextOfKin.fullName} />
        <Row label="Relationship" value={nextOfKin.relationship} />
        <Row label="Phone" value={nextOfKin.phone} />
      </Section>

      <Section title="Plan">
        <Row label="Selected Plan" value={plan?.name ?? "—"} />
        <Row label="Annual Premium" value={plan?.priceLabel ?? "—"} />
      </Section>

      <Section title="Facility">
        <Row label="Facility" value={facility?.name ?? "—"} />
        <Row label="Address" value={facility?.address ?? "—"} />
        <Row label="Ward / LGA" value={facility ? `${facility.ward}, ${facility.lga}` : "—"} />
      </Section>
    </div>
  );
}
