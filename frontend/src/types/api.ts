// Shared API types mirroring the backend models.

export type Role = "ENROLLEE" | "ADMIN";
export type FacilityType =
  | "PRIMARY"
  | "SECONDARY"
  | "TERTIARY"
  | "PHARMACY"
  | "DIAGNOSTIC";
export type Ownership = "PUBLIC" | "PRIVATE" | "FAITH_BASED";
export type Gender = "MALE" | "FEMALE";
export type Relationship = "SPOUSE" | "CHILD" | "PARENT" | "OTHER";
export type EnrolmentStatus = "PENDING" | "ACTIVE" | "EXPIRED" | "CANCELLED";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface State {
  id: number;
  name: string;
  code: string | null;
}

export interface Lga {
  id: number;
  name: string;
  stateId: number;
}

export interface Ward {
  id: number;
  name: string;
  lgaId: number;
}

export interface Facility {
  id: number;
  name: string;
  type: FacilityType;
  ownership: Ownership;
  address: string | null;
  phone: string | null;
  email: string | null;
  isAccredited: boolean;
  stateId: number;
  lgaId: number;
  wardId: number | null;
  state: { id: number; name: string };
  lga: { id: number; name: string };
  ward: { id: number; name: string } | null;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface FacilityListResponse {
  data: Facility[];
  pagination: Pagination;
}

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  price: number;
  coverage: string[];
  isActive: boolean;
}

export interface DependentInput {
  firstName: string;
  lastName: string;
  relationship: Relationship;
  dateOfBirth: string;
  gender: Gender;
}

export interface CreateEnrolmentInput {
  planId: string;
  facilityId: number;
  dateOfBirth: string;
  gender: Gender;
  address?: string;
  occupation?: string;
  dependents?: DependentInput[];
}

export interface Enrolment {
  id: string;
  enrolmentNumber: string;
  status: EnrolmentStatus;
  dateOfBirth: string;
  gender: Gender;
  address: string | null;
  occupation: string | null;
  plan: Plan;
  facility: Facility;
  dependents: (DependentInput & { id: string })[];
}
