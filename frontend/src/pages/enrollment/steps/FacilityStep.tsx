import { useMemo, useState } from "react";
import { MapPin, Search, Stethoscope } from "lucide-react";
import { KADUNA_LGAS } from "../data";
import { useEnrollmentFacilities } from "../api";
import { FormField } from "../FormField";

export function FacilityStep({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (facilityId: string) => void;
  error?: string;
}) {
  const { data: allFacilities = [], isLoading, error: loadError } = useEnrollmentFacilities();
  const [search, setSearch] = useState("");
  const [lga, setLga] = useState("");
  const [ward, setWard] = useState("");

  const wardOptions = useMemo(
    () => [...new Set(allFacilities.filter((f) => !lga || f.lga === lga).map((f) => f.ward))].sort(),
    [allFacilities, lga],
  );

  const facilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allFacilities.filter((f) => {
      if (lga && f.lga !== lga) return false;
      if (ward && f.ward !== ward) return false;
      if (q && !`${f.name} ${f.address} ${f.ward}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allFacilities, search, lga, ward]);

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-[#2E324D]">Healthcare Facility</h2>
      <p className="text-sm text-gray-500">Choose the facility where you&apos;ll receive primary care.</p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="Search">
          <div className="flex items-center gap-2 bg-gray-100 rounded-lg px-3">
            <Search size={16} className="text-gray-400" />
            <input
              className="bg-transparent w-full outline-none py-2.5 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, address or ward"
            />
          </div>
        </FormField>
        <FormField label="LGA">
          <select
            className="input"
            value={lga}
            onChange={(e) => {
              setLga(e.target.value);
              setWard("");
            }}
          >
            <option value="">All LGAs</option>
            {KADUNA_LGAS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Ward">
          <select className="input" value={ward} onChange={(e) => setWard(e.target.value)} disabled={!wardOptions.length}>
            <option value="">All wards</option>
            {wardOptions.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      {error && <p className="text-xs text-[#EC3338]">{error}</p>}

      <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
        {isLoading ? (
          <p className="text-sm text-gray-400 text-center py-8">Loading facilities…</p>
        ) : loadError ? (
          <p className="text-sm text-[#EC3338] text-center py-8">{loadError.message}</p>
        ) : facilities.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-8">No facilities match your search.</p>
        ) : (
          facilities.map((f) => (
            <label
              key={f.id}
              className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                value === f.id ? "border-[#A8D235] bg-[#A8D235]/10" : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <input
                type="radio"
                name="facility"
                className="accent-[#A8D235] mt-1"
                checked={value === f.id}
                onChange={() => onChange(f.id)}
              />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[#2E324D] text-sm">{f.name}</p>
                <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                  <MapPin size={12} /> {f.address} · {f.ward}, {f.lga}
                </p>
                <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                  <Stethoscope size={12} className="text-[#A8D235]" />
                  {[f.primaryCare && "Primary care", f.secondaryCare && "Secondary care"].filter(Boolean).join(" · ")}
                </p>
              </div>
            </label>
          ))
        )}
      </div>
    </div>
  );
}
