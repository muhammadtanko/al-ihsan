import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  MapPin,
  Phone,
  Search,
  Building2,
  BadgeCheck,
  Filter,
  X,
  ArrowRight,
} from "lucide-react";
import Footer from "../components/footer";
import { api } from "../lib/api";
import type {
  Facility,
  Lga,
  Pagination,
  State,
  Ward,
} from "../types/api";

const FACILITY_TYPES = [
  { value: "", label: "All types" },
  { value: "PRIMARY", label: "Primary" },
  { value: "SECONDARY", label: "Secondary" },
  { value: "TERTIARY", label: "Tertiary" },
  { value: "PHARMACY", label: "Pharmacy" },
  { value: "DIAGNOSTIC", label: "Diagnostic" },
];

const OWNERSHIPS = [
  { value: "", label: "All ownership" },
  { value: "PUBLIC", label: "Public" },
  { value: "PRIVATE", label: "Private" },
  { value: "FAITH_BASED", label: "Faith-based" },
];

const typeBadge: Record<string, string> = {
  PRIMARY: "bg-[#A8D235]/20 text-[#5d7416]",
  SECONDARY: "bg-blue-100 text-blue-700",
  TERTIARY: "bg-purple-100 text-purple-700",
  PHARMACY: "bg-amber-100 text-amber-700",
  DIAGNOSTIC: "bg-pink-100 text-pink-700",
};

const FacilitiesPage = () => {
  const [states, setStates] = useState<State[]>([]);
  const [lgas, setLgas] = useState<Lga[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);

  const [stateId, setStateId] = useState("");
  const [lgaId, setLgaId] = useState("");
  const [wardId, setWardId] = useState("");
  const [type, setType] = useState("");
  const [ownership, setOwnership] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(false);

  // Load states once
  useEffect(() => {
    api.getStates().then(setStates).catch(() => setStates([]));
  }, []);

  // Cascade: state -> LGAs
  useEffect(() => {
    setLgaId("");
    setWards([]);
    setWardId("");
    if (!stateId) {
      setLgas([]);
      return;
    }
    api.getLgas(Number(stateId)).then(setLgas).catch(() => setLgas([]));
  }, [stateId]);

  // Cascade: LGA -> wards
  useEffect(() => {
    setWardId("");
    if (!lgaId) {
      setWards([]);
      return;
    }
    api.getWards(Number(lgaId)).then(setWards).catch(() => setWards([]));
  }, [lgaId]);

  // Reset to page 1 whenever a filter changes
  useEffect(() => {
    setPage(1);
  }, [stateId, lgaId, wardId, type, ownership, search]);

  // Fetch facilities whenever filters/page change (debounced for search)
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .getFacilities({
          stateId: stateId ? Number(stateId) : undefined,
          lgaId: lgaId ? Number(lgaId) : undefined,
          wardId: wardId ? Number(wardId) : undefined,
          type: type || undefined,
          ownership: ownership || undefined,
          search: search || undefined,
          page,
          pageSize: 12,
        })
        .then((res) => {
          setFacilities(res.data);
          setPagination(res.pagination);
        })
        .catch(() => {
          setFacilities([]);
          setPagination(null);
        })
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [stateId, lgaId, wardId, type, ownership, search, page]);

  const clearFilters = () => {
    setStateId("");
    setLgaId("");
    setWardId("");
    setType("");
    setOwnership("");
    setSearch("");
  };

  const hasFilters =
    stateId || lgaId || wardId || type || ownership || search;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <section className="bg-gradient-to-br from-[#2E324D] to-[#3a3f5f] text-white py-14 px-4">
        <div className="container mx-auto max-w-6xl">
          <h1 className="text-3xl md:text-4xl font-bold mb-3">
            Accredited <span className="text-[#A8D235]">Facilities</span>
          </h1>
          <p className="text-gray-200 max-w-2xl">
            Find a healthcare provider in our network. Filter by state, LGA, and
            ward to locate facilities closest to you.
          </p>
        </div>
      </section>

      <div className="container mx-auto max-w-6xl px-4 py-10">
        {/* Filters */}
        <div className="bg-white rounded-2xl shadow-md p-5 md:p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="flex items-center gap-2 font-bold text-[#2E324D]">
              <Filter size={18} className="text-[#A8D235]" /> Filters
            </h2>
            {hasFilters && (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1 text-sm font-semibold text-[#EC3338] bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg"
              >
                <X size={16} /> Clear all
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Select
              label="State"
              value={stateId}
              onChange={setStateId}
              options={[
                { value: "", label: "All states" },
                ...states.map((s) => ({ value: String(s.id), label: s.name })),
              ]}
            />
            <Select
              label="LGA"
              value={lgaId}
              onChange={setLgaId}
              disabled={!stateId}
              options={[
                { value: "", label: stateId ? "All LGAs" : "Select a state first" },
                ...lgas.map((l) => ({ value: String(l.id), label: l.name })),
              ]}
            />
            <Select
              label="Ward"
              value={wardId}
              onChange={setWardId}
              disabled={!lgaId}
              options={[
                { value: "", label: lgaId ? "All wards" : "Select an LGA first" },
                ...wards.map((w) => ({ value: String(w.id), label: w.name })),
              ]}
            />
            <Select
              label="Type"
              value={type}
              onChange={setType}
              options={FACILITY_TYPES}
            />
            <Select
              label="Ownership"
              value={ownership}
              onChange={setOwnership}
              options={OWNERSHIPS}
            />
            <div>
              <label className="text-sm font-semibold text-[#2E324D]">
                Search
              </label>
              <div className="flex items-center gap-2 mt-1.5 bg-gray-100 rounded-lg px-3">
                <Search size={18} className="text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name or address..."
                  className="bg-transparent w-full outline-none py-2.5 text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-gray-600 text-sm">
            {pagination
              ? `${pagination.total} facilit${pagination.total === 1 ? "y" : "ies"} found`
              : " "}
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-20">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#A8D235] border-t-transparent" />
          </div>
        ) : facilities.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-md p-12 text-center">
            <Building2 className="mx-auto text-gray-300 mb-3" size={48} />
            <p className="text-gray-500">
              No facilities match your filters. Try widening your search.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {facilities.map((f) => (
              <motion.div
                key={f.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="bg-white rounded-2xl shadow-md p-5 border border-gray-100 hover:border-[#A8D235] hover:shadow-lg transition-all"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <h3 className="font-bold text-[#2E324D] leading-snug">
                    {f.name}
                  </h3>
                  {f.isAccredited && (
                    <BadgeCheck
                      className="text-[#A8D235] flex-shrink-0"
                      size={20}
                    />
                  )}
                </div>

                <span
                  className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full mb-3 ${typeBadge[f.type] ?? "bg-gray-100 text-gray-600"}`}
                >
                  {f.type}
                </span>

                <div className="space-y-2 text-sm text-gray-600">
                  <p className="flex items-start gap-2">
                    <MapPin size={16} className="text-[#A8D235] mt-0.5" />
                    <span>
                      {f.ward ? `${f.ward.name}, ` : ""}
                      {f.lga.name}, {f.state.name}
                    </span>
                  </p>
                  {f.phone && (
                    <p className="flex items-center gap-2">
                      <Phone size={16} className="text-[#A8D235]" />
                      {f.phone}
                    </p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 mt-10">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-4 py-2 rounded-lg border border-gray-300 bg-gray-100 text-sm font-medium disabled:opacity-40 hover:bg-gray-200"
            >
              Previous
            </button>
            <span className="text-sm text-gray-600 px-2">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
              disabled={page >= pagination.totalPages}
              className="px-4 py-2 rounded-lg border border-gray-300 bg-gray-100 text-sm font-medium disabled:opacity-40 hover:bg-gray-200"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* CTA */}
      <section className="bg-gradient-to-br from-[#2E324D] to-[#3a3f5f] text-white py-14 px-4">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="text-2xl md:text-3xl font-bold mb-3">
            Found your preferred facility?
          </h2>
          <p className="text-gray-200 mb-8">
            Enroll today and choose it as your primary healthcare provider.
          </p>
          <Link
            to="/enrollment"
            className="inline-flex items-center justify-center gap-2 bg-[#A8D235] text-[#2E324D] px-8 py-4 rounded-lg font-bold text-lg hover:bg-[#92bb2d] transition-all transform hover:scale-105 shadow-lg"
          >
            Enroll Now <ArrowRight size={20} />
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
};

function Select({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="text-sm font-semibold text-[#2E324D]">{label}</label>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full bg-gray-100 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#A8D235] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default FacilitiesPage;
