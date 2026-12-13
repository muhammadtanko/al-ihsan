// The public Enroll Now flow's calls to the API (no sign-in needed).

import { useQuery } from "@tanstack/react-query";
import { http } from "../../lib/http";
import type { EnrollmentFacility, HealthPlan } from "./data";
import type { EnrollmentFormState, EnrollmentResult } from "./types";

export interface PaymentAccount {
  bankName: string;
  accountNumber: string;
  accountName: string;
  proofWhatsApp: string; // where proof of payment is sent
}

// The one account everyone pays into when they choose bank transfer.
export function usePaymentAccount() {
  return useQuery({
    queryKey: ["public", "payment-account"],
    queryFn: () => http.get<PaymentAccount>("/public/payment-account"),
    staleTime: FIVE_MINUTES,
  });
}


const FIVE_MINUTES = 5 * 60_000;

export function useHealthPlans() {
  return useQuery({
    queryKey: ["public", "plans"],
    queryFn: () => http.get<HealthPlan[]>("/public/plans"),
    staleTime: FIVE_MINUTES,
  });
}

export function useEnrollmentFacilities() {
  return useQuery({
    queryKey: ["public", "facilities"],
    queryFn: async () =>
      (
        await http.get<(Omit<EnrollmentFacility, "address" | "ward"> & { address: string | null; ward: string | null })[]>(
          "/public/facilities",
        )
      ).map((f): EnrollmentFacility => ({ ...f, address: f.address ?? "", ward: f.ward ?? "" })),
    staleTime: FIVE_MINUTES,
  });
}

// Submits the finished form. Payment is simulated by the server (details are
// checked but never stored), which returns the enrollment and membership numbers.
export function submitEnrollment(form: EnrollmentFormState): Promise<EnrollmentResult> {
  const { personal, contact, nextOfKin, card } = form;
  const details = {
    personal: { ...personal, middleName: personal.middleName.trim() || undefined, nin: personal.nin || undefined },
    contact,
    nextOfKin,
    planId: form.planId,
    facilityId: form.facilityId,
    payment:
      form.paymentMethod === "card"
        ? { method: "card", ...card }
        : { method: "transfer" },
  };
  if (!form.photo) return http.post<EnrollmentResult>("/public/enrollment", details);
  const upload = new FormData();
  upload.set("data", JSON.stringify(details));
  upload.set("photo", form.photo);
  return http.upload<EnrollmentResult>("/public/enrollment", upload);
}
