import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  User,
  Building2,
  ShieldCheck,
  Users,
  ClipboardCheck,
  AlertCircle,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import type {
  DependentInput,
  Facility,
  Gender,
  Lga,
  Plan,
  Relationship,
  State,
  Ward,
} from "../types/api";

const STEPS = [
  { id: 1, label: "Personal", icon: User },
  { id: 2, label: "Facility", icon: Building2 },
  { id: 3, label: "Plan", icon: ShieldCheck },
  { id: 4, label: "Dependents", icon: Users },
  { id: 5, label: "Review", icon: ClipboardCheck },
];

const naira = (n: number) => `₦${n.toLocaleString()}`;

const EnrollPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Personal
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [address, setAddress] = useState("");
  const [occupation, setOccupation] = useState("");

  // Facility selection
  const [states, setStates] = useState<State[]>([]);
  const [lgas, setLgas] = useState<Lga[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [stateId, setStateId] = useState("");
  const [lgaId, setLgaId] = useState("");
  const [wardId, setWardId] = useState("");
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [facilityId, setFacilityId] = useState<number | null>(null);

  // Plans
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planId, setPlanId] = useState("");

  // Dependents
  const [dependents, setDependents] = useState<DependentInput[]>([]);

  // Load reference data
  useEffect(() => {
    api.getStates().then(setStates).catch(() => {});
    api.getPlans().then(setPlans).catch(() => {});
    // If already enrolled, send to dashboard
    api.getMyEnrolment().then(() => navigate("/dashboard")).catch(() => {});
  }, [navigate]);

  useEffect(() => {
    setLgaId("");
    setWardId("");
    setWards([]);
    if (!stateId) return setLgas([]);
    api.getLgas(Number(stateId)).then(setLgas).catch(() => setLgas([]));
  }, [stateId]);

  useEffect(() => {
    setWardId("");
    if (!lgaId) return setWards([]);
    api.getWards(Number(lgaId)).then(setWards).catch(() => setWards([]));
  }, [lgaId]);

  // Load facilities for the chosen area
  useEffect(() => {
    if (!stateId) {
      setFacilities([]);
      return;
    }
    api
      .getFacilities({
        stateId: Number(stateId),
        lgaId: lgaId ? Number(lgaId) : undefined,
        wardId: wardId ? Number(wardId) : undefined,
        pageSize: 50,
      })
      .then((res) => setFacilities(res.data))
      .catch(() => setFacilities([]));
  }, [stateId, lgaId, wardId]);

  const selectedFacility = useMemo(
    () => facilities.find((f) => f.id === facilityId) ?? null,
    [facilities, facilityId],
  );
  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === planId) ?? null,
    [plans, planId],
  );

  const canContinue = (): boolean => {
    switch (step) {
      case 1:
        return Boolean(dateOfBirth && gender);
      case 2:
        return facilityId !== null;
      case 3:
        return Boolean(planId);
      case 4:
        return dependents.every(
          (d) =>
            d.firstName &&
            d.lastName &&
            d.relationship &&
            d.dateOfBirth &&
            d.gender,
        );
      default:
        return true;
    }
  };

  const next = () => {
    setError(null);
    if (!canContinue()) {
      setError("Please complete the required fields before continuing.");
      return;
    }
    setStep((s) => Math.min(STEPS.length, s + 1));
  };
  const back = () => {
    setError(null);
    setStep((s) => Math.max(1, s - 1));
  };

  const addDependent = () =>
    setDependents((d) => [
      ...d,
      {
        firstName: "",
        lastName: "",
        relationship: "CHILD",
        dateOfBirth: "",
        gender: "MALE",
      },
    ]);

  const updateDependent = (
    index: number,
    patch: Partial<DependentInput>,
  ) =>
    setDependents((d) =>
      d.map((dep, i) => (i === index ? { ...dep, ...patch } : dep)),
    );

  const removeDependent = (index: number) =>
    setDependents((d) => d.filter((_, i) => i !== index));

  const submit = async () => {
    setError(null);
    if (!facilityId || !planId || !gender) {
      setError("Some required information is missing.");
      return;
    }
    setSubmitting(true);
    try {
      await api.createEnrolment({
        planId,
        facilityId,
        dateOfBirth,
        gender,
        address: address || undefined,
        occupation: occupation || undefined,
        dependents,
      });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Enrolment failed. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-bold text-[#2E324D] mb-1 text-center">
          Self-Enrolment
        </h1>
        <p className="text-gray-600 text-center mb-8">
          Welcome{user ? `, ${user.firstName}` : ""} — let&apos;s set up your
          health plan.
        </p>

        {/* Stepper */}
        <div className="flex items-center justify-between mb-10">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <div key={s.id} className="flex items-center flex-1 last:flex-none">
                <div className="flex flex-col items-center">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                      done
                        ? "bg-[#A8D235] text-white"
                        : active
                          ? "bg-[#2E324D] text-[#A8D235]"
                          : "bg-gray-200 text-gray-400"
                    }`}
                  >
                    {done ? <Check size={18} /> : <Icon size={18} />}
                  </div>
                  <span
                    className={`text-xs mt-2 hidden sm:block ${active ? "text-[#2E324D] font-semibold" : "text-gray-400"}`}
                  >
                    {s.label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mx-2 ${step > s.id ? "bg-[#A8D235]" : "bg-gray-200"}`}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8">
          {error && (
            <div className="flex items-center gap-2 bg-red-50 text-[#EC3338] border border-red-200 rounded-lg p-3 mb-6 text-sm">
              <AlertCircle size={18} /> {error}
            </div>
          )}

          {/* Step 1: Personal */}
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-[#2E324D]">
                Personal Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Labeled label="Date of Birth *">
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="input"
                  />
                </Labeled>
                <Labeled label="Gender *">
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="input"
                  >
                    <option value="">Select gender</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                  </select>
                </Labeled>
              </div>
              <Labeled label="Residential Address">
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, city"
                  className="input"
                />
              </Labeled>
              <Labeled label="Occupation">
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="e.g. Teacher"
                  className="input"
                />
              </Labeled>
            </div>
          )}

          {/* Step 2: Facility */}
          {step === 2 && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-[#2E324D]">
                Choose a Primary Provider
              </h2>
              <p className="text-sm text-gray-500">
                Filter by location, then select the facility where you&apos;ll
                receive care.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Labeled label="State">
                  <select
                    value={stateId}
                    onChange={(e) => setStateId(e.target.value)}
                    className="input"
                  >
                    <option value="">Select state</option>
                    {states.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Labeled>
                <Labeled label="LGA">
                  <select
                    value={lgaId}
                    onChange={(e) => setLgaId(e.target.value)}
                    disabled={!stateId}
                    className="input"
                  >
                    <option value="">All LGAs</option>
                    {lgas.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </Labeled>
                <Labeled label="Ward">
                  <select
                    value={wardId}
                    onChange={(e) => setWardId(e.target.value)}
                    disabled={!lgaId}
                    className="input"
                  >
                    <option value="">All wards</option>
                    {wards.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </Labeled>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {!stateId ? (
                  <p className="text-sm text-gray-400 text-center py-6">
                    Select a state to see facilities.
                  </p>
                ) : facilities.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-6">
                    No facilities in this area.
                  </p>
                ) : (
                  facilities.map((f) => (
                    <label
                      key={f.id}
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        facilityId === f.id
                          ? "border-[#A8D235] bg-[#A8D235]/10"
                          : "border-gray-200 bg-gray-50 hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="facility"
                        checked={facilityId === f.id}
                        onChange={() => setFacilityId(f.id)}
                        className="accent-[#A8D235]"
                      />
                      <div>
                        <p className="font-semibold text-[#2E324D] text-sm">
                          {f.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {f.type} ·{" "}
                          {f.ward ? `${f.ward.name}, ` : ""}
                          {f.lga.name}, {f.state.name}
                        </p>
                      </div>
                    </label>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Step 3: Plan */}
          {step === 3 && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-[#2E324D]">
                Select a Health Plan
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {plans.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setPlanId(p.id)}
                    className={`text-left p-5 rounded-xl border-2 transition-all ${
                      planId === p.id
                        ? "border-[#A8D235] bg-[#A8D235]/5 shadow-md"
                        : "border-gray-200 bg-gray-50 hover:border-gray-300"
                    }`}
                  >
                    <h3 className="font-bold text-[#2E324D]">{p.name}</h3>
                    <p className="text-2xl font-bold text-[#A8D235] my-2">
                      {naira(p.price)}
                      <span className="text-xs text-gray-400 font-normal">
                        {" "}
                        /yr
                      </span>
                    </p>
                    <ul className="space-y-1 mt-3">
                      {p.coverage.slice(0, 4).map((c) => (
                        <li
                          key={c}
                          className="flex items-start gap-1.5 text-xs text-gray-600"
                        >
                          <Check
                            size={14}
                            className="text-[#A8D235] mt-0.5 flex-shrink-0"
                          />
                          {c}
                        </li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Dependents */}
          {step === 4 && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-[#2E324D]">
                  Dependents{" "}
                  <span className="text-sm font-normal text-gray-400">
                    (optional)
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={addDependent}
                  className="flex items-center gap-1 text-sm font-semibold text-[#2E324D] bg-[#A8D235] px-3 py-1.5 rounded-lg hover:bg-[#92bb2d]"
                >
                  <Plus size={16} /> Add
                </button>
              </div>

              {dependents.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-6">
                  No dependents added. You can add spouse, children or parents.
                </p>
              )}

              {dependents.map((d, i) => (
                <div
                  key={i}
                  className="border border-gray-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-semibold text-[#2E324D]">
                      Dependent {i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeDependent(i)}
                      className="text-[#EC3338] bg-red-50 hover:bg-red-100 p-1.5 rounded"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      className="input"
                      placeholder="First name"
                      value={d.firstName}
                      onChange={(e) =>
                        updateDependent(i, { firstName: e.target.value })
                      }
                    />
                    <input
                      className="input"
                      placeholder="Last name"
                      value={d.lastName}
                      onChange={(e) =>
                        updateDependent(i, { lastName: e.target.value })
                      }
                    />
                    <select
                      className="input"
                      value={d.relationship}
                      onChange={(e) =>
                        updateDependent(i, {
                          relationship: e.target.value as Relationship,
                        })
                      }
                    >
                      <option value="SPOUSE">Spouse</option>
                      <option value="CHILD">Child</option>
                      <option value="PARENT">Parent</option>
                      <option value="OTHER">Other</option>
                    </select>
                    <select
                      className="input"
                      value={d.gender}
                      onChange={(e) =>
                        updateDependent(i, { gender: e.target.value as Gender })
                      }
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                    </select>
                    <input
                      type="date"
                      className="input sm:col-span-2"
                      value={d.dateOfBirth}
                      onChange={(e) =>
                        updateDependent(i, { dateOfBirth: e.target.value })
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 5: Review */}
          {step === 5 && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-[#2E324D]">
                Review &amp; Confirm
              </h2>
              <ReviewRow label="Name" value={`${user?.firstName} ${user?.lastName}`} />
              <ReviewRow label="Date of Birth" value={dateOfBirth} />
              <ReviewRow label="Gender" value={gender} />
              {address && <ReviewRow label="Address" value={address} />}
              {occupation && <ReviewRow label="Occupation" value={occupation} />}
              <ReviewRow
                label="Primary Provider"
                value={selectedFacility?.name ?? "—"}
              />
              <ReviewRow
                label="Plan"
                value={
                  selectedPlan
                    ? `${selectedPlan.name} (${naira(selectedPlan.price)}/yr)`
                    : "—"
                }
              />
              <ReviewRow
                label="Dependents"
                value={
                  dependents.length
                    ? dependents
                        .map((d) => `${d.firstName} ${d.lastName}`)
                        .join(", ")
                    : "None"
                }
              />
            </div>
          )}

          {/* Nav buttons */}
          <div className="flex justify-between mt-8 pt-6 border-t border-gray-100">
            <button
              type="button"
              onClick={back}
              disabled={step === 1}
              className="flex items-center gap-1 px-5 py-2.5 rounded-lg border border-gray-300 bg-gray-100 font-medium text-gray-700 disabled:opacity-40 hover:bg-gray-200"
            >
              <ChevronLeft size={18} /> Back
            </button>
            {step < STEPS.length ? (
              <button
                type="button"
                onClick={next}
                className="flex items-center gap-1 px-6 py-2.5 rounded-lg bg-[#A8D235] text-[#2E324D] font-bold hover:bg-[#92bb2d]"
              >
                Continue <ChevronRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={submitting}
                className="flex items-center gap-1 px-6 py-2.5 rounded-lg bg-[#EC3338] text-white font-bold hover:bg-[#d62d32] disabled:opacity-60"
              >
                {submitting ? "Submitting..." : "Complete Enrolment"}
                <Check size={18} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

function Labeled({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-sm font-semibold text-[#2E324D]">{label}</label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-2 border-b border-gray-100 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="font-semibold text-[#2E324D] text-right">{value}</span>
    </div>
  );
}

export default EnrollPage;
