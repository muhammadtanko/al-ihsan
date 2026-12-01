// Per-person page access for the console.
//
// A role only supplies the *default* pages. The administrator can then grant or
// revoke any page for any individual from the Access Control screen. The server
// stores only the differences from the role default and enforces the result on
// every request; each user object carries its current `screens`, `defaultScreens`
// and `accessOverride` (see usersStore.ts).

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { http } from "../../lib/http";
import { ME_QUERY_KEY } from "../auth/ConsoleAuthContext";
import { USERS_QUERY_KEY } from "./usersStore";
import type { ConsoleUser, ScreenId } from "../types";

function useRefreshAfterChange() {
  const qc = useQueryClient();
  return (users: ConsoleUser[] | ConsoleUser) => {
    const list = Array.isArray(users) ? users : [users];
    qc.setQueryData<ConsoleUser[]>(USERS_QUERY_KEY, (current) =>
      Array.isArray(users) ? users : current?.map((u) => list.find((n) => n.id === u.id) ?? u),
    );
    // The change might be to the signed-in person's own pages.
    void qc.invalidateQueries({ queryKey: ME_QUERY_KEY });
  };
}

export function useSetUserAccess() {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: ({ user, screens }: { user: Pick<ConsoleUser, "id">; screens: ScreenId[] }) =>
      http.put<ConsoleUser>(`/access/${user.id}`, { screens }),
    onSuccess: refresh,
  });
}

export function useResetAccess() {
  const refresh = useRefreshAfterChange();
  return useMutation({
    // One person, or everyone when no id is given.
    mutationFn: (userId?: string) =>
      userId ? http.delete<ConsoleUser>(`/access/${userId}`) : http.post<ConsoleUser[]>("/access/reset-all"),
    onSuccess: refresh,
  });
}
