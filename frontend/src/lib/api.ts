import type {
  AuthResponse,
  CreateEnrolmentInput,
  Enrolment,
  Facility,
  FacilityListResponse,
  Lga,
  Plan,
  State,
  User,
  Ward,
} from "../types/api";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";
const TOKEN_KEY = "alihsan_token";

export const tokenStore = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = tokenStore.get();
  const headers = new Headers(options.headers);
  if (options.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data as { error?: string }).error ?? "Request failed",
      (data as { details?: unknown }).details,
    );
  }
  return data as T;
}

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}

export const api = {
  // Auth
  register: (body: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    password: string;
  }) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  me: () => request<User & { enrolment: Enrolment | null }>("/auth/me"),

  // Geography
  getStates: () => request<State[]>("/geo/states"),
  getLgas: (stateId: number) =>
    request<Lga[]>(`/geo/states/${stateId}/lgas`),
  getWards: (lgaId: number) => request<Ward[]>(`/geo/lgas/${lgaId}/wards`),

  // Facilities
  getFacilities: (params: {
    stateId?: number;
    lgaId?: number;
    wardId?: number;
    type?: string;
    ownership?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) => request<FacilityListResponse>(`/facilities${qs(params)}`),

  getFacility: (id: number) => request<Facility>(`/facilities/${id}`),

  // Plans
  getPlans: () => request<Plan[]>("/plans"),

  // Enrolment
  createEnrolment: (body: CreateEnrolmentInput) =>
    request<Enrolment>("/enrolment", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getMyEnrolment: () => request<Enrolment>("/enrolment/me"),
};
