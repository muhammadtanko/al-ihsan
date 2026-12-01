import { Link } from "react-router-dom";
import { CheckCircle2, IdCard } from "lucide-react";
import { useEnrollmentFacilities, useHealthPlans } from "../api";
import type { EnrollmentFormState, EnrollmentResult } from "../types";

export function SuccessStep({ form, result }: { form: EnrollmentFormState; result: EnrollmentResult }) {
  const { data: plans = [] } = useHealthPlans();
  const { data: facilities = [] } = useEnrollmentFacilities();
  const plan = plans.find((p) => p.id === form.planId);
  const facility = facilities.find((f) => f.id === form.facilityId);
  const fullName = [form.personal.firstName, form.personal.middleName, form.personal.lastName]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="text-center">
      <CheckCircle2 className="mx-auto text-[#A8D235] mb-4" size={56} />
      <h2 className="text-2xl font-bold text-[#2E324D] mb-1">Enrollment Successful</h2>
      <p className="text-gray-500 mb-8">
        Welcome to AL-IHSAN, {form.personal.firstName || "there"}. A confirmation has been sent to{" "}
        {form.contact.email || "your email"}.
      </p>

      <div className="bg-gradient-to-br from-[#2E324D] to-[#3a3f5f] text-white rounded-2xl shadow-xl p-6 text-left relative overflow-hidden mb-8">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#A8D235] rounded-full opacity-20 blur-2xl" />
        <div className="flex items-center gap-2 mb-6 relative z-10">
          <IdCard className="text-[#A8D235]" />
          <span className="font-semibold">AL-IHSAN Member</span>
        </div>
        <div className="grid grid-cols-2 gap-4 relative z-10">
          <div>
            <p className="text-xs text-gray-300 uppercase tracking-wide">Enrollment Number</p>
            <p className="text-lg font-bold tracking-wider">{result.enrollmentNumber}</p>
          </div>
          <div>
            <p className="text-xs text-gray-300 uppercase tracking-wide">Enrollee Number</p>
            <p className="text-lg font-bold tracking-wider">{result.membershipNumber}</p>
          </div>
          <div className="col-span-2 border-t border-white/10 pt-3">
            <p className="text-xs text-gray-300 uppercase tracking-wide">Member</p>
            <p className="font-semibold">{fullName}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left mb-8">
        <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Selected Plan</p>
          <p className="font-bold text-[#2E324D]">{plan?.name}</p>
          <p className="text-sm text-[#A8D235] font-semibold">{plan?.priceLabel}</p>
        </div>
        <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
          <p className="text-xs text-gray-400 uppercase tracking-wide mb-1">Primary Healthcare Facility</p>
          <p className="font-bold text-[#2E324D]">{facility?.name}</p>
          <p className="text-sm text-gray-500">
            {facility?.ward}, {facility?.lga}
          </p>
        </div>
      </div>

      <p className="text-xs text-gray-400 mb-6">
        Your membership is confirmed as of {new Date(result.enrolledAt).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })}. Keep your Enrollment and Membership numbers safe — you&apos;ll need them when visiting your facility or contacting support.
      </p>

      <Link
        to="/"
        className="inline-flex items-center justify-center gap-2 bg-[#A8D235] text-[#2E324D] px-6 py-3 rounded-lg font-bold hover:bg-[#92bb2d] transition-all"
      >
        Back to Home
      </Link>
    </div>
  );
}
