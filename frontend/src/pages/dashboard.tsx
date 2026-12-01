import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  MapPin,
  Users,
  CreditCard,
  ArrowRight,
  IdCard,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import type { Enrolment } from "../types/api";

const naira = (n: number) => `₦${n.toLocaleString()}`;

const statusStyles: Record<string, string> = {
  ACTIVE: "bg-[#A8D235]/20 text-[#5d7416]",
  PENDING: "bg-amber-100 text-amber-700",
  EXPIRED: "bg-red-100 text-[#EC3338]",
  CANCELLED: "bg-gray-200 text-gray-600",
};

const DashboardPage = () => {
  const { user } = useAuth();
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getMyEnrolment()
      .then(setEnrolment)
      .catch((err) => {
        if (!(err instanceof ApiError && err.status === 404)) {
          // unexpected error; leave enrolment null
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#A8D235] border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-[#2E324D] mb-1">
          Hello, {user?.firstName} 👋
        </h1>
        <p className="text-gray-600 mb-8">Your health coverage at a glance.</p>

        {!enrolment ? (
          <div className="bg-white rounded-2xl shadow-md p-10 text-center">
            <ShieldCheck className="mx-auto text-[#A8D235] mb-4" size={48} />
            <h2 className="text-xl font-bold text-[#2E324D] mb-2">
              You&apos;re not enrolled yet
            </h2>
            <p className="text-gray-600 mb-6">
              Complete your self-enrolment to activate your health plan.
            </p>
            <Link
              to="/enroll"
              className="inline-flex items-center gap-2 bg-[#A8D235] text-[#2E324D] px-6 py-3 rounded-lg font-bold hover:bg-[#92bb2d] transition-all"
            >
              Start Enrolment <ArrowRight size={18} />
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Membership card */}
            <div className="bg-gradient-to-br from-[#2E324D] to-[#3a3f5f] text-white rounded-2xl shadow-xl p-6 relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#A8D235] rounded-full opacity-20 blur-2xl" />
              <div className="flex items-center justify-between mb-6 relative z-10">
                <div className="flex items-center gap-2">
                  <IdCard className="text-[#A8D235]" />
                  <span className="font-semibold">Al-Ihsan Member</span>
                </div>
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full ${statusStyles[enrolment.status]}`}
                >
                  {enrolment.status}
                </span>
              </div>
              <p className="text-sm text-gray-300 relative z-10">
                Enrolment Number
              </p>
              <p className="text-2xl font-bold tracking-wider mb-4 relative z-10">
                {enrolment.enrolmentNumber}
              </p>
              <p className="text-lg font-semibold relative z-10">
                {user?.firstName} {user?.lastName}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <InfoCard icon={<ShieldCheck />} title="Plan">
                <p className="font-bold text-[#2E324D]">
                  {enrolment.plan.name}
                </p>
                <p className="text-[#A8D235] font-semibold">
                  {naira(enrolment.plan.price)} / year
                </p>
              </InfoCard>

              <InfoCard icon={<MapPin />} title="Primary Provider">
                <p className="font-bold text-[#2E324D]">
                  {enrolment.facility.name}
                </p>
                <p className="text-sm text-gray-500">
                  {enrolment.facility.lga?.name},{" "}
                  {enrolment.facility.state?.name}
                </p>
              </InfoCard>

              <InfoCard icon={<Users />} title="Dependents">
                {enrolment.dependents.length === 0 ? (
                  <p className="text-gray-500 text-sm">No dependents</p>
                ) : (
                  <ul className="text-sm text-gray-700 space-y-1">
                    {enrolment.dependents.map((d) => (
                      <li key={d.id}>
                        {d.firstName} {d.lastName}{" "}
                        <span className="text-gray-400">
                          ({d.relationship.toLowerCase()})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </InfoCard>

              <InfoCard icon={<CreditCard />} title="Coverage">
                <ul className="text-sm text-gray-700 space-y-1">
                  {enrolment.plan.coverage.slice(0, 4).map((c) => (
                    <li key={c}>• {c}</li>
                  ))}
                </ul>
              </InfoCard>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

function InfoCard({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl shadow-md p-5">
      <div className="flex items-center gap-2 text-[#A8D235] mb-3">
        {icon}
        <h3 className="font-semibold text-[#2E324D]">{title}</h3>
      </div>
      {children}
    </div>
  );
}

export default DashboardPage;
