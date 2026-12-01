import { useState } from "react";
import { UserPlus } from "lucide-react";
import { useConsoleData } from "../data/ConsoleDataContext";
import { useToast } from "../components/Toast";
import { useConsoleAuth } from "../auth/ConsoleAuthContext";
import { errorMessage } from "../../lib/http";
import { statusTone } from "../data/utils";
import { UserInfoModal } from "../components/InfoModals";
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
        <button onClick={close} className="text-sm text-gray-500 px-3 py-2 hover:underline">
          Cancel
        </button>
        <Button variant="primary" onClick={submit} loading={register.isPending}>
          {register.isPending ? "Registering…" : "Register user"}
        </Button>
      </DialogActions>
    </Modal>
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
            <button onClick={onClose} className="text-sm text-gray-500 px-3 py-2 hover:underline">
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
  const { users: rows, isLoading, error } = useUsers();
  const { user: me } = useConsoleAuth();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<ManagedUser | null>(null);
  const [viewing, setViewing] = useState<ManagedUser | null>(null);

  return (
    <div className="space-y-3">
      <ModuleHeader
        n="08"
        title="HR / Staff"
        description="Internal users and their console roles — the role determines which modules appear (RBAC)."
        action={
          <Button variant="primary" onClick={() => setOpen(true)}>
            <UserPlus size={15} /> Register user
          </Button>
        }
      />

      <Panel className="p-3">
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
                  {s.id === me?.id ? (
                    <span className="text-[11px] text-gray-400">You</span>
                  ) : s.role === "administrator" && me?.role !== "administrator" ? null : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation(); // the row itself opens the info window
                        setTarget(s);
                      }}
                      className={`text-xs font-semibold hover:underline whitespace-nowrap ${s.status === "Disabled" ? "text-[#5d7416]" : "text-[#EC3338]"
                        }`}
                    >
                      {s.status === "Disabled" ? "Re-enable" : "Disable"}
                    </button>
                  )}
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
      <UserInfoModal user={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
