// Console logins (staff + facility accounts) from the API. Registering a user
// happens from HR / Staff; their pages are managed in Access Control.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http, tokenStore } from "../../lib/http";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import type { ConsoleRole, ConsoleUser } from "../types";

export const USERS_QUERY_KEY = ["console", "users"] as const;

export type ManagedUser = ConsoleUser;

// Staff roles with their default department. Facility accounts are registered
// separately (they link to a facility record instead of having a department).
export const STAFF_ROLE_OPTIONS: { value: Exclude<ConsoleRole, "facility">; label: string; dept: string }[] = [
  { value: "administrator", label: "Administrator", dept: "Operations" },
  { value: "medical-officer", label: "Medical Officer", dept: "Clinical Review" },
  { value: "desk-officer", label: "Desk Officer", dept: "Front Desk" },
  { value: "hr-staff", label: "HR Staff", dept: "Human Resources" },
  { value: "finance-officer", label: "Finance Officer", dept: "Finance" },
];

export const ROLE_LABEL: Record<ConsoleRole, string> = {
  ...(Object.fromEntries(STAFF_ROLE_OPTIONS.map((r) => [r.value, r.label])) as Record<
    Exclude<ConsoleRole, "facility">,
    string
  >),
  facility: "Facility",
};

// Everyone with a console login. Needs the HR or Access Control page.
export function useUsers(): { users: ManagedUser[]; isLoading: boolean; error: Error | null } {
  const { screens } = useConsoleAuth();
  const enabled = screens.includes("hr") || screens.includes("access");
  const q = useQuery({
    queryKey: USERS_QUERY_KEY,
    queryFn: () => http.get<ManagedUser[]>("/user"),
    enabled,
  });
  return { users: q.data ?? [], isLoading: enabled && q.isLoading, error: q.error };
}

// Disable a login (it can no longer sign in, and a session already open ends on its next
// request), re-enable it, or mark it on leave.
export function useSetUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ManagedUser["status"] }) =>
      http.patch<ManagedUser>(`/user/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: USERS_QUERY_KEY }),
  });
}

// An administrator sets a new password for anyone. The person is signed out elsewhere;
// when it's your own, the fresh token that comes back keeps this session going.
export function useSetPassword() {
  return useMutation({
    mutationFn: async ({ id, password }: { id: string; password: string }) => {
      const res = await http.patch<ManagedUser & { token: string | null }>(`/user/${id}/password`, { password });
      if (res.token) tokenStore.set(res.token);
      return res;
    },
  });
}

export interface RegisterUserInput {
  name: string;
  email: string;
  role: ConsoleRole;
  dept: string;
  password: string;
  facilityId?: string;
}

export function useRegisterUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterUserInput) =>
      http.post<ManagedUser>("/user", {
        ...input,
        name: input.name.trim() || undefined,
        dept: input.dept.trim() || undefined,
        facilityId: input.role === "facility" ? input.facilityId : undefined,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: USERS_QUERY_KEY }),
  });
}
