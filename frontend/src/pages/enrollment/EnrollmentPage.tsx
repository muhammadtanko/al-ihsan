import { useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, Lock } from "lucide-react";
import Footer from "../../components/footer";
import { submitEnrollment } from "./api";
import { errorMessage } from "../../lib/http";
import { Stepper, STEPS } from "./Stepper";
import { PersonalStep } from "./steps/PersonalStep";
import { ContactStep } from "./steps/ContactStep";
import { NextOfKinStep } from "./steps/NextOfKinStep";
import { PlanStep } from "./steps/PlanStep";
import { FacilityStep } from "./steps/FacilityStep";
import { ReviewStep } from "./steps/ReviewStep";
import { PaymentStep } from "./steps/PaymentStep";
import { SuccessStep } from "./steps/SuccessStep";
import { EMPTY_FORM, type EnrollmentFormState, type EnrollmentResult } from "./types";

type FieldErrors = Record<string, string>;

function required(value: string, label: string, errors: FieldErrors, key: string) {
  if (!value.trim()) errors[key] = `${label} is required.`;
}

export default function EnrollmentPage() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<EnrollmentFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<EnrollmentResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const update = <K extends keyof EnrollmentFormState>(section: K, patch: Partial<EnrollmentFormState[K]>) => {
    setForm((f) => ({ ...f, [section]: { ...(f[section] as object), ...patch } }));
  };

  const validateStep = (): FieldErrors => {
    const e: FieldErrors = {};
    if (step === 1) {
      required(form.personal.firstName, "First name", e, "firstName");
      required(form.personal.lastName, "Last name", e, "lastName");
      required(form.personal.dateOfBirth, "Date of birth", e, "dateOfBirth");
      required(form.personal.gender, "Gender", e, "gender");
      required(form.personal.maritalStatus, "Marital status", e, "maritalStatus");
      if (form.personal.nin && !/^\d{11}$/.test(form.personal.nin)) e.nin = "A NIN has 11 digits. Leave it blank if you don't have it.";
    } else if (step === 2) {
      required(form.contact.email, "Email address", e, "email");
      if (form.contact.email && !/\S+@\S+\.\S+/.test(form.contact.email)) e.email = "Enter a valid email address.";
      required(form.contact.phone, "Phone number", e, "phone");
      required(form.contact.address, "Residential address", e, "address");
      required(form.contact.lga, "LGA", e, "lga");
    } else if (step === 3) {
      required(form.nextOfKin.fullName, "Full name", e, "fullName");
      required(form.nextOfKin.relationship, "Relationship", e, "relationship");
      required(form.nextOfKin.phone, "Phone number", e, "phone");
    } else if (step === 4) {
      if (!form.planId) e.planId = "Select a healthcare plan to continue.";
    } else if (step === 5) {
      if (!form.facilityId) e.facilityId = "Select a healthcare facility to continue.";
    } else if (step === 7) {
      if (form.paymentMethod === "card") {
        required(form.card.cardNumber, "Card number", e, "cardNumber");
        required(form.card.expiryDate, "Expiry date", e, "expiryDate");
        required(form.card.cvv, "CVV", e, "cvv");
        required(form.card.cardholderName, "Cardholder name", e, "cardholderName");
      }
      // Bank transfer: nothing to enter — everyone pays into the one account shown.
    }
    return e;
  };

  const next = () => {
    const e = validateStep();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setStep((s) => Math.min(STEPS.length, s + 1));
  };

  const back = () => {
    setErrors({});
    setStep((s) => Math.max(1, s - 1));
  };

  const pay = async () => {
    const e = validateStep();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // The server records the enrollment and simulates the payment — there's no
      // gateway to confirm against yet, and card details are never stored.
      setResult(await submitEnrollment(form));
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4">
        <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-xl p-6 md:p-10">
          <SuccessStep form={form} result={result} />
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold text-[#2E324D] mb-1 text-center">Enrollment</h1>
        <p className="text-gray-600 text-center mb-8">
          Complete the steps below to activate your AL-IHSAN health plan.
        </p>

        <Stepper step={step} />

        <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8">
          {Object.keys(errors).length > 0 && (
            <div className="flex items-center gap-2 bg-red-50 text-[#EC3338] border border-red-200 rounded-lg p-3 mb-6 text-sm">
              <AlertCircle size={18} /> Please complete the required fields before continuing.
            </div>
          )}

          {submitError && (
            <div role="alert" className="flex items-center gap-2 bg-red-50 text-[#EC3338] border border-red-200 rounded-lg p-3 mb-6 text-sm">
              <AlertCircle size={18} /> {submitError}
            </div>
          )}

          {step === 1 && (
            <PersonalStep
              value={form.personal}
              onChange={(patch) => update("personal", patch)}
              errors={errors}
              photo={form.photo}
              onPhotoChange={(photo) => setForm((f) => ({ ...f, photo }))}
            />
          )}
          {step === 2 && (
            <ContactStep value={form.contact} onChange={(patch) => update("contact", patch)} errors={errors} />
          )}
          {step === 3 && (
            <NextOfKinStep value={form.nextOfKin} onChange={(patch) => update("nextOfKin", patch)} errors={errors} />
          )}
          {step === 4 && (
            <PlanStep value={form.planId} onChange={(planId) => setForm((f) => ({ ...f, planId }))} />
          )}
          {step === 5 && (
            <FacilityStep
              value={form.facilityId}
              onChange={(facilityId) => setForm((f) => ({ ...f, facilityId }))}
              error={errors.facilityId}
            />
          )}
          {step === 6 && <ReviewStep form={form} />}
          {step === 7 && (
            <PaymentStep
              planId={form.planId}
              method={form.paymentMethod}
              onMethodChange={(paymentMethod) => setForm((f) => ({ ...f, paymentMethod }))}
              card={form.card}
              onCardChange={(patch) => update("card", patch)}
              errors={errors}
            />
          )}

          <div className="flex justify-between mt-8 pt-6 border-t border-gray-100">
            <button
              type="button"
              onClick={back}
              disabled={step === 1}
              className="flex items-center gap-1 px-5 py-2.5 rounded-lg border border-gray-300 bg-gray-100 font-medium text-gray-700 disabled:opacity-40 hover:bg-gray-200"
            >
              <ChevronLeft size={18} /> Back
            </button>
            {step < STEPS.length ? (
              <button
                type="button"
                onClick={next}
                className="flex items-center gap-1 px-6 py-2.5 rounded-lg bg-[#A8D235] text-[#2E324D] font-bold hover:bg-[#92bb2d]"
              >
                Continue <ChevronRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={pay}
                disabled={submitting}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#EC3338] text-white font-bold hover:bg-[#d62d32] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> Processing…
                  </>
                ) : (
                  <>
                    <Lock size={16} />
                    {form.paymentMethod === "transfer" ? "I've Paid — Complete Enrollment" : "Pay & Complete Enrollment"}
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
