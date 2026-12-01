import {
  Building2,
  Check,
  ClipboardCheck,
  CreditCard,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

export const STEPS: { id: number; label: string; icon: LucideIcon }[] = [
  { id: 1, label: "Personal", icon: User },
  { id: 2, label: "Contact", icon: Phone },
  { id: 3, label: "Next of Kin", icon: UserPlus },
  { id: 4, label: "Plan", icon: ShieldCheck },
  { id: 5, label: "Facility", icon: Building2 },
  { id: 6, label: "Review", icon: ClipboardCheck },
  { id: 7, label: "Payment", icon: CreditCard },
];

export function Stepper({ step }: { step: number }) {
  return (
    <div className="flex items-center justify-between mb-10 overflow-x-auto pb-2">
      {STEPS.map((s, i) => {
        const Icon = s.icon;
        const active = step === s.id;
        const done = step > s.id;
        return (
          <div key={s.id} className="flex items-center flex-1 last:flex-none min-w-[36px]">
            <div className="flex flex-col items-center">
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                  done
                    ? "bg-[#A8D235] text-white"
                    : active
                      ? "bg-[#2E324D] text-[#A8D235]"
                      : "bg-gray-200 text-gray-400"
                }`}
              >
                {done ? <Check size={16} /> : <Icon size={16} />}
              </div>
              <span
                className={`text-[10px] sm:text-xs mt-2 hidden sm:block whitespace-nowrap ${
                  active ? "text-[#2E324D] font-semibold" : "text-gray-400"
                }`}
              >
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-0.5 mx-1.5 sm:mx-2 ${step > s.id ? "bg-[#A8D235]" : "bg-gray-200"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}
