// Public enrollment flow (the website's Enroll Now button). Plans and facilities
// come from the API and the finished form is submitted to it — see api.ts.

export type Gender = "Male" | "Female";
export type MaritalStatus = "Single" | "Married" | "Divorced" | "Widowed";
export type NextOfKinRelationship = "Spouse" | "Parent" | "Sibling" | "Child" | "Other";
export type PlanId = "individual" | "family";
export type PaymentMethod = "card" | "transfer";

export interface PersonalInfo {
  firstName: string;
  lastName: string;
  middleName: string;
  dateOfBirth: string;
  gender: Gender | "";
  maritalStatus: MaritalStatus | "";
  nin: string; // National Identification Number — optional, 11 digits when given
}

export interface ContactInfo {
  email: string;
  phone: string;
  address: string;
  lga: string;
}

export interface NextOfKinInfo {
  fullName: string;
  relationship: NextOfKinRelationship | "";
  phone: string;
}

export interface CardDetails {
  cardNumber: string;
  expiryDate: string;
  cvv: string;
  cardholderName: string;
}

export interface EnrollmentFormState {
  photo: File | null; // passport photo, uploaded with the form
  personal: PersonalInfo;
  contact: ContactInfo;
  nextOfKin: NextOfKinInfo;
  planId: PlanId | "";
  facilityId: string;
  paymentMethod: PaymentMethod;
  card: CardDetails;
}

export interface EnrollmentResult {
  enrollmentNumber: string;
  membershipNumber: string;
  enrolledAt: string;
}

export const EMPTY_FORM: EnrollmentFormState = {
  photo: null,
  personal: { firstName: "", lastName: "", middleName: "", dateOfBirth: "", gender: "", maritalStatus: "", nin: "" },
  contact: { email: "", phone: "", address: "", lga: "" },
  nextOfKin: { fullName: "", relationship: "", phone: "" },
  planId: "",
  facilityId: "",
  paymentMethod: "card",
  card: { cardNumber: "", expiryDate: "", cvv: "", cardholderName: "" },
};
