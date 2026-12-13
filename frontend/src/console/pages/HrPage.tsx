import { useState } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useToast } from "../components/Toast";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { errorMessage } from "../../lib/http";
import { statusTone } from "../data/utils";
import { UserInfoModal } from "../components/InfoModals";
import { minLength, required, useFormValidation } from "../components/useFormValidation";
import { ExportButton } from "../components/ExportButton";
import { distinct, FilterSelect, matches, SearchFilter } from "../components/Filters";
import {
  Button,
  DialogActions,
  DialogTitle,
  Field,
  Input,
  Modal,
  ModuleHeader,
  Panel,
  Select,
  Table,
  Tag,
  Td,
  Th,
} from "../components/blueprint";
import {
  ROLE_LABEL,
  STAFF_ROLE_OPTIONS,
  useRegisterUser,
  useSetPassword,
  useSetUserStatus,
  useUsers,
  type ManagedUser,
  type RegisterUserInput,
} from "../access/usersStore";
import type { StaffRole } from "../types";

const ROLE_TONE: Record<StaffRole, "accent" | "accent-2" | "neutral"> = {
  Administrator: "accent",
  "Medical Officer": "accent-2",
  "Desk Officer": "neutral",
  "HR Staff": "neutral",
  "Finance Officer": "neutral",
  Facility: "accent-2",
};

const EMPTY_FORM: RegisterUserInput = {
  name: "",
  email: "",
  role: "desk-officer",
  dept: "",
  password: "",
  facilityId: "",
};

const ROLE_CHOICES = [
  ...STAFF_ROLE_OPTIONS.map((r) => ({ value: r.value, label: r.label })),
  { value: "facility" as const, label: "Facility" },
];

function RegisterUserDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const register = useRegisterUser();
  const { facilities } = useConsoleData();
  const { users } = useUsers();
  // A facility can only have one login, so those already taken cannot be picked.
  const loginOf = new Map(users.filter((u) => u.facilityId).map((u) => [u.facilityId, u]));
  const available = facilities.filter((f) => !loginOf.has(f.id)).length;
  const { toast } = useToast();
  const [form, setForm] = useState<RegisterUserInput>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const isFacility = form.role === "facility";

  const close = () => {
    setForm(EMPTY_FORM);
    setError(null);
    onClose();
  };

  const submit = () => {
    const facility = facilities.find((f) => f.id === form.facilityId);
    if (isFacility && !facility) {
      setError("Select the facility this account belongs to.");
      return;
    }
    if (!isFacility && !form.name.trim()) {
      setError("Full name is required.");
      return;
    }
    if (!form.email.trim() || !form.password) {
      setError("Email and password are required.");
      return;
    }
    if (!/\S+@\S+\.\S+/.test(form.email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    const input: RegisterUserInput = isFacility
      ? { ...form, name: form.name.trim() || facility!.name, dept: facility!.name }
      : { ...form, facilityId: undefined };
    register.mutate(input, {
      onSuccess: (user) => {
        toast(`${user.name} registered as ${user.title} (${user.id}). Assign pages in Access Control.`);
        close();
      },
      onError: (err) => setError(err instanceof Error ? err.message : "Could not register user."),
    });
  };

  return (
    <Modal open={open} onClose={close} width="520px">
      <DialogTitle>Register user</DialogTitle>
      <p className="text-sm text-gray-500 mb-3">
        Creates a console login. The role sets the starting pages; adjust them any time in Access Control.
      </p>
      {error && <div className="border border-[#EC3338]/30 bg-red-50 text-[#EC3338] text-sm px-3 py-2 mb-3">{error}</div>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="User type *" className="col-span-2">
          <Select
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as RegisterUserInput["role"], facilityId: "" }))}
          >
            {ROLE_CHOICES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        {isFacility && (
          <Field
            label="Facility *"
            className="col-span-2"
            hint={`${available} of ${facilities.length} facilities do not have a login yet — a facility can have only one user.`}
          >
            <Select value={form.facilityId} onChange={(e) => setForm((f) => ({ ...f, facilityId: e.target.value }))}>
              <option value="">Select a facility</option>
              {facilities.map((f) => (
                <option key={f.id} value={f.id} disabled={loginOf.has(f.id)}>
                  {f.name} — {f.code} · {f.tier} · {f.lga}
                  {loginOf.has(f.id) ? " (already has a login)" : ""}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field
          label={isFacility ? "Account name" : "Full name *"}
          className="col-span-2"
          hint={isFacility ? "Optional — defaults to the facility's name" : undefined}
        >
          <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </Field>
        <Field label="Email *" className={isFacility ? "col-span-2" : ""}>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="name@alihsan.example"
          />
        </Field>
        {!isFacility && (
          <Field label="Department" hint="Defaults to the role's department">
            <Input value={form.dept} onChange={(e) => setForm((f) => ({ ...f, dept: e.target.value }))} />
          </Field>
        )}
        <Field label="Temporary password *" className="col-span-2" hint="At least 6 characters">
          <Input
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          />
        </Field>
      </div>
      <DialogActions>
        <button onClick={close} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={register.isPending}>
          {register.isPending ? "Registering…" : "Register user"}
        </Button>
      </DialogActions>
    </Modal>
  );
}

function ChangePasswordDialog({ user, onClose }: { user: ManagedUser | null; onClose: () => void }) {
  return (
    <Modal open={!!user} onClose={onClose} width="460px">
      {user && <ChangePasswordForm key={user.id} user={user} onClose={onClose} />}
    </Modal>
  );
}

function ChangePasswordForm({ user, onClose }: { user: ManagedUser; onClose: () => void }) {
  const change = useSetPassword();
  const { user: me } = useConsoleAuth();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [visible, setVisible] = useState(false);
  const own = user.id === me?.id;
  const v = useFormValidation(() => ({
    password: required(password, "Enter the new password.") ?? minLength(password, 6, "At least 6 characters."),
    again: required(again, "Type the password again.") ?? (again !== password ? "The two passwords don't match." : undefined),
  }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!v.attempt()) return;
    change.mutate(
      { id: user.id, password },
      {
        onSuccess: () => {
          toast(own ? "Your password has been changed." : `Password changed for ${user.name}. Give them the new one.`);
          onClose();
        },
        onError: (err) => toast(errorMessage(err)),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogTitle>{own ? "Change your password" : "Change password"}</DialogTitle>
      <p className="text-sm text-gray-600 mb-3">
        {own ? (
          "You stay signed in here; any other session of yours is signed out."
        ) : (
          <>
            Set a new password for <strong>{user.name}</strong> ({user.email}). If they&apos;re signed in, they&apos;ll be
            signed out and will need the new one.
          </>
        )}
      </p>
      <div className="space-y-3">
        <Field label="New password" required hint="At least 6 characters" error={v.shown("password")}>
          <Input
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            invalid={!!v.shown("password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Confirm new password" required error={v.shown("again")}>
          <Input
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            invalid={!!v.shown("again")}
            value={again}
            onChange={(e) => setAgain(e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Show passwords
        </label>
      </div>
      <DialogActions>
        <button type="button" onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
          Cancel
        </button>
        <Button type="submit" variant="primary" loading={change.isPending}>
          {change.isPending ? "Saving…" : "Change password"}
        </Button>
      </DialogActions>
    </form>
  );
}

function DisableUserDialog({ user, onClose }: { user: ManagedUser | null; onClose: () => void }) {
  const setStatus = useSetUserStatus();
  const { toast } = useToast();
  const disabling = user?.status !== "Disabled";

  const confirm = () => {
    if (!user) return;
    setStatus.mutate(
      { id: user.id, status: disabling ? "Disabled" : "Active" },
      {
        onSuccess: () => {
          toast(disabling ? `${user.name} has been disabled and can no longer sign in.` : `${user.name} is active again.`);
          onClose();
        },
        onError: (err) => toast(errorMessage(err)),
      },
    );
  };

  return (
    <Modal open={!!user} onClose={onClose} width="460px">
      {user && (
        <>
          <DialogTitle>{disabling ? "Disable this user?" : "Re-enable this user?"}</DialogTitle>
          <p className="text-sm text-gray-600">
            {disabling ? (
              <>
                <strong>{user.name}</strong> ({user.email}) won&apos;t be able to sign in, and if they&apos;re signed in
                now they&apos;ll be signed out on their next action. Their records are kept, and you can re-enable them
                at any time.
              </>
            ) : (
              <>
                <strong>{user.name}</strong> ({user.email}) will be able to sign in again with their existing password.
              </>
            )}
          </p>
          <DialogActions>
            <button onClick={onClose} className="text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 px-3 py-2">
              Cancel
            </button>
            <Button variant={disabling ? "danger" : "primary"} onClick={confirm} loading={setStatus.isPending}>
              {disabling ? "Disable user" : "Re-enable user"}
            </Button>
          </DialogActions>
        </>
      )}
    </Modal>
  );
}

export default function HrPage() {
  const { users, isLoading, error } = useUsers();
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const rows = users.filter(
    (u) => (!role || u.role === role) && (!status || u.status === status) && matches(search, [u.name, u.email, u.id, u.dept]),
  );
  const shownFilters = [role && ROLE_LABEL[role as keyof typeof ROLE_LABEL], status, search.trim() && `search "${search.trim()}"`].filter(Boolean).join(", ");
  const { user: me } = useConsoleAuth();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<ManagedUser | null>(null);
  const [resetting, setResetting] = useState<ManagedUser | null>(null);
  const isAdmin = me?.role === "administrator";
  const [viewing, setViewing] = useState<ManagedUser | null>(null);

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="08"
        title="HR / Staff"
        description="Internal users and their console roles — the role determines which modules appear (RBAC)."
        action={
          <div className="flex flex-wrap gap-2">
            <ExportButton dataset="users" ids={rows.map((u) => u.id)} filters={shownFilters} />
            <Button variant="primary" onClick={() => setOpen(true)}>
              <UserPlus size={15} /> Register user
            </Button>
          </div>
        }
      />

      <Panel className="p-3">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <FilterSelect label="Role" all="All roles" value={role} onChange={setRole} options={distinct(users.map((u) => u.role)).map((r) => ({ value: r, label: ROLE_LABEL[r as keyof typeof ROLE_LABEL] }))} />
          <FilterSelect label="Status" all="Any status" value={status} onChange={setStatus} options={distinct(users.map((u) => u.status))} className="w-40" />
          <SearchFilter value={search} onChange={setSearch} placeholder="Name, email, ID" />
          <span className="text-[11px] text-gray-500 ml-auto">
            Showing {rows.length} of {users.length}
          </span>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Staff ID</Th>
              <Th>Name</Th>
              <Th>Console role</Th>
              <Th>Department</Th>
              <Th>Email</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr
                key={s.id}
                onClick={() => setViewing(s)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setViewing(s);
                    }
                  }}
                  tabIndex={0}
                title="Click to view this person's details and codes"
                aria-label={`View ${s.name}`}
                className={`group cursor-pointer transition-colors hover:bg-[#A8D235]/20 focus:bg-[#A8D235]/20 focus:outline-none ${s.status === "Disabled" ? "opacity-60" : ""}`}
              >
                <Td mono>{s.id}</Td>
                <Td className="font-medium">{s.name}</Td>
                <Td>
                  <Tag tone={ROLE_TONE[ROLE_LABEL[s.role] as StaffRole]}>{ROLE_LABEL[s.role]}</Tag>
                </Td>
                <Td className="text-sm">{s.dept}</Td>
                <Td className="text-sm text-gray-600">{s.email}</Td>
                <Td>
                  <Tag tone={statusTone(s.status)}>{s.status}</Tag>
                </Td>
                <Td right>
                  <span className="inline-flex items-center justify-end gap-3">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation(); // the row itself opens the info window
                          setResetting(s);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E324D] bg-[#2E324D]/[0.07] hover:bg-[#2E324D]/15 px-2 py-1 whitespace-nowrap"
                        aria-label={`Change password for ${s.name}`}
                      >
                        <KeyRound size={13} /> Password
                      </button>
                    )}
                    {s.id === me?.id ? (
                      <span className="text-[11px] text-gray-400">You</span>
                    ) : s.role === "administrator" && !isAdmin ? null : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation(); // the row itself opens the info window
                          setTarget(s);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        className={`text-xs font-semibold px-2 py-1 whitespace-nowrap ${
                          s.status === "Disabled" ? "text-[#5d7416] bg-[#A8D235]/20 hover:bg-[#A8D235]/35" : "text-[#EC3338] bg-red-50 hover:bg-red-100"
                        }`}
                      >
                        {s.status === "Disabled" ? "Re-enable" : "Disable"}
                      </button>
                    )}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {isLoading && <p className="text-sm text-gray-500 py-4 text-center">Loading staff…</p>}
        {error && <p className="text-sm text-[#EC3338] py-4 text-center">{error.message}</p>}
        <p className="text-[11px] text-gray-500 mt-2">
          MFA applies to the Administrator role. Health data and PII are masked from roles that don&apos;t
          need them.
        </p>
      </Panel>

      <RegisterUserDialog open={open} onClose={() => setOpen(false)} />
      <DisableUserDialog user={target} onClose={() => setTarget(null)} />
      <ChangePasswordDialog user={resetting} onClose={() => setResetting(null)} />
      <UserInfoModal user={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
