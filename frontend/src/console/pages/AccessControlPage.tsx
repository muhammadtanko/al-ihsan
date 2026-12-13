import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { statusTone } from "../data/utils";
import { useResetAccess, useSetUserAccess } from "../access/accessStore";
import { NAV_DEFS } from "../data/nav";
import { useToast } from "../components/Toast";
import { Button, ModuleHeader, Panel, Table, Tag, Td, Th } from "../components/blueprint";
import { ROLE_LABEL, useUsers, type ManagedUser } from "../access/usersStore";
import { errorMessage } from "../../lib/http";
import type { ScreenId } from "../types";
import { ExportButton } from "../components/ExportButton";
import { distinct, FilterSelect, matches, SearchFilter } from "../components/Filters";

export default function AccessControlPage() {
  const { users, isLoading, error } = useUsers();
  const [role, setRole] = useState("");
  const [changedOnly, setChangedOnly] = useState("");
  const [search, setSearch] = useState("");
  const shown = users.filter(
    (u) => (!role || u.role === role) && (!changedOnly || u.accessOverride !== null) && matches(search, [u.name, u.email, u.id]),
  );
  const shownFilters = [role && ROLE_LABEL[role as keyof typeof ROLE_LABEL], changedOnly && "customised only", search.trim() && `search "${search.trim()}"`]
    .filter(Boolean)
    .join(", ");
  const setAccess = useSetUserAccess();
  const resetAccess = useResetAccess();
  const { toast } = useToast();

  const toggle = (user: ManagedUser, screen: ScreenId) => {
    const current = user.screens;
    const has = current.includes(screen);
    const next = has ? current.filter((s) => s !== screen) : [...current, screen];
    const label = NAV_DEFS.find(([, id]) => id === screen)?.[2] ?? screen;
    setAccess.mutate(
      { user, screens: next },
      {
        onSuccess: () => toast(`${user.name}: ${label} ${has ? "revoked" : "granted"}.`),
        onError: (err) => toast(errorMessage(err)),
      },
    );
  };

  const customised = users.filter((u) => u.accessOverride !== null).length;

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="12"
        title="Access Control"
        description="Choose which pages each staff member can open. A role only sets the starting pages — tick or untick any page for any person."
        action={
          <div className="flex flex-wrap gap-2">
            <ExportButton dataset="access" ids={shown.map((u) => u.id)} filters={shownFilters} />
            <Button
              variant="secondary"
              disabled={customised === 0}
              onClick={() =>
                resetAccess.mutate(undefined, {
                  onSuccess: () => toast("All access reset to role defaults."),
                  onError: (err) => toast(errorMessage(err)),
                })
              }
            >
              <RotateCcw size={14} /> Reset all to defaults
            </Button>
          </div>
        }
      />

      <div className="flex gap-2 flex-wrap text-[11px] text-gray-500 items-center">
        <span className="inline-block w-3 h-3 border border-[#A8D235] bg-[#A8D235]/25" /> Role default
        <span className="inline-block w-3 h-3 border border-[#2E324D]/40 bg-[#2E324D]/10 ml-3" /> Changed by an administrator
        <span className="ml-3">Changes are saved on the server and apply to that person's very next request.</span>
      </div>

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <FilterSelect label="Role" all="All roles" value={role} onChange={setRole} options={distinct(users.map((u) => u.role)).map((r) => ({ value: r, label: ROLE_LABEL[r as keyof typeof ROLE_LABEL] }))} />
          <FilterSelect label="Access" all="Everyone" value={changedOnly} onChange={setChangedOnly} options={[{ value: "custom", label: "Customised only" }]} />
          <SearchFilter value={search} onChange={setSearch} placeholder="Name, email, ID" />
          <span className="text-[11px] text-gray-500 ml-auto">
            Showing {shown.length} of {users.length}
          </span>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Person</Th>
              {NAV_DEFS.map(([n, id, label]) => (
                <th
                  key={id}
                  scope="col"
                  className="border-b border-[#2E324D]/15 py-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500 text-center align-bottom min-w-[68px]"
                >
                  <div className="font-mono opacity-60">{n}</div>
                  {label}
                </th>
              ))}
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((user) => {
              const effective = user.screens;
              const defaults = user.defaultScreens;
              const isCustom = user.accessOverride !== null;
              return (
                <tr key={user.id} className="border-b border-black/5">
                  <Td>
                    <div className="font-medium">{user.name}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Tag tone={user.role === "administrator" ? "accent" : "neutral"}>{ROLE_LABEL[user.role]}</Tag>
                      {user.status === "Disabled" && <Tag tone={statusTone("Disabled")}>Disabled</Tag>}
                      {isCustom && <Tag tone="accent-2">Customised</Tag>}
                    </div>
                    <div className="text-[11px] text-gray-500 font-mono mt-0.5">{user.email}</div>
                  </Td>
                  {NAV_DEFS.map(([, id, label]) => {
                    const checked = effective.includes(id);
                    const isDefault = defaults.includes(id);
                    const adminOnly = id === "audit"; // never grantable to non-administrators
                    const locked = (user.role === "administrator" && (id === "access" || adminOnly)) || (adminOnly && user.role !== "administrator");
                    const changed = checked !== isDefault;
                    return (
                      <td key={id} className="py-2.5 px-1 text-center align-middle">
                        <label
                          className={`inline-flex items-center justify-center w-7 h-7 border ${
                            changed
                              ? "border-[#2E324D]/40 bg-[#2E324D]/10"
                              : isDefault
                                ? "border-[#A8D235] bg-[#A8D235]/25"
                                : "border-transparent"
                          } ${locked ? "opacity-50" : "cursor-pointer"}`}
                          title={
                            adminOnly && user.role !== "administrator"
                              ? "The audit log is for administrators only"
                              : locked
                                ? id === "audit"
                                  ? "Administrators always keep the audit log"
                                  : "Administrators always keep Access Control"
                                : undefined
                          }
                        >
                          <input
                            type="checkbox"
                            className="accent-[#2E324D]"
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggle(user, id)}
                            aria-label={`${label} for ${user.name}`}
                          />
                        </label>
                      </td>
                    );
                  })}
                  <Td right>
                    <button
                      type="button"
                      disabled={!isCustom}
                      onClick={() =>
                        resetAccess.mutate(user.id, {
                          onSuccess: () => toast(`${user.name} reset to ${ROLE_LABEL[user.role]} defaults.`),
                          onError: (err) => toast(errorMessage(err)),
                        })
                      }
                      className="text-xs font-semibold text-[#5d7416] font-semibold bg-[#A8D235]/20 hover:bg-[#A8D235]/35 px-2 py-0.5 disabled:text-gray-300 disabled:bg-gray-100 disabled:hover:bg-gray-100 whitespace-nowrap"
                    >
                      Reset
                    </button>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        {isLoading && <p className="text-sm text-gray-500 py-4 text-center">Loading people…</p>}
        {error && <p className="text-sm text-[#EC3338] py-4 text-center">{error.message}</p>}
      </Panel>
    </div>
  );
}
