import { Check } from "lucide-react";
import { useHealthPlans } from "../api";
import type { PlanId } from "../types";

export function PlanStep({ value, onChange }: { value: PlanId | ""; onChange: (planId: PlanId) => void }) {
  const { data: plans = [], isLoading, error } = useHealthPlans();
  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-[#2E324D]">Healthcare Plan</h2>
      <p className="text-sm text-gray-500">Choose the plan that fits you.</p>
      {isLoading && <p className="text-sm text-gray-400 text-center py-8">Loading plans…</p>}
      {error && <p className="text-sm text-[#EC3338] text-center py-8">{error.message}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plans.map((plan) => (
          <button
            type="button"
            key={plan.id}
            onClick={() => onChange(plan.id)}
            className={`text-left p-5 rounded-xl border-2 transition-all flex flex-col ${
              value === plan.id ? "border-[#A8D235] bg-[#A8D235]/5 shadow-md" : "border-gray-200 bg-gray-50 hover:border-gray-300"
            }`}
          >
            <h3 className="font-bold text-[#2E324D]">{plan.name}</h3>
            <p className="text-xl font-bold text-[#A8D235] my-2">{plan.priceLabel}</p>
            <p className="text-xs text-gray-500 mb-3">{plan.description}</p>
            <ul className="space-y-1.5 mt-auto">
              {plan.benefits.map((b) => (
                <li key={b} className="flex items-start gap-1.5 text-xs text-gray-600">
                  <Check size={14} className="text-[#A8D235] mt-0.5 flex-shrink-0" />
                  {b}
                </li>
              ))}
            </ul>
          </button>
        ))}
      </div>
    </div>
  );
}
