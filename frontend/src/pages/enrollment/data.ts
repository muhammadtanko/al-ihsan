import type { PlanId } from "./types";

export const KADUNA_LGAS = [
  "Birnin Gwari",
  "Chikun",
  "Giwa",
  "Igabi",
  "Ikara",
  "Jaba",
  "Jema'a",
  "Kachia",
  "Kaduna North",
  "Kaduna South",
  "Kagarko",
  "Kajuru",
  "Kaura",
  "Kauru",
  "Kubau",
  "Kudan",
  "Lere",
  "Makarfi",
  "Sabon Gari",
  "Sanga",
  "Soba",
  "Zangon Kataf",
  "Zaria",
];

// Plans and facilities are served by the API (see api.ts).
export interface HealthPlan {
  id: PlanId;
  name: string;
  price: number;
  priceLabel: string;
  description: string;
  benefits: string[];
}

export interface EnrollmentFacility {
  id: string;
  name: string;
  address: string;
  lga: string;
  ward: string;
  primaryCare: boolean;
  secondaryCare: boolean;
}
