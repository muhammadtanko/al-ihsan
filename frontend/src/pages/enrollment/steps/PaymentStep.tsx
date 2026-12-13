import { useState } from "react";
import { Building2, Check, Copy, CreditCard } from "lucide-react";
import { useHealthPlans, usePaymentAccount } from "../api";
import { FormField } from "../FormField";
import type { CardDetails, PaymentMethod, PlanId } from "../types";

const naira = (n: number) => `₦${n.toLocaleString()}`;

function CopyValue({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked — the value is on screen to copy by hand */
    }
  };
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-gray-100 last:border-b-0">
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
        <p className={`font-bold text-[#2E324D] break-words ${mono ? "font-mono text-lg tracking-wider" : ""}`}>{value}</p>
      </div>
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-1 shrink-0 text-xs font-semibold text-[#2E324D] border border-gray-300 bg-gray-100 rounded-md px-2.5 py-1.5 hover:bg-gray-200"
        aria-label={`Copy ${label}`}
      >
        {copied ? <Check size={13} className="text-[#5d7416]" /> : <Copy size={13} />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function PaymentStep({
  planId,
  method,
  onMethodChange,
  card,
  onCardChange,
  errors,
}: {
  planId: PlanId | "";
  method: PaymentMethod;
  onMethodChange: (method: PaymentMethod) => void;
  card: CardDetails;
  onCardChange: (patch: Partial<CardDetails>) => void;
  errors: Partial<Record<string, string>>;
}) {
  const { data: plans = [] } = useHealthPlans();
  const { data: account, isLoading: accountLoading, error: accountError } = usePaymentAccount();
  const plan = plans.find((p) => p.id === planId);
  const amountLabel = plan ? naira(plan.price) : "—";

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-[#2E324D]">Payment</h2>
      <p className="text-sm text-gray-500">
        Amount due: <span className="font-bold text-[#2E324D]">{amountLabel}</span> ({plan?.name})
      </p>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onMethodChange("card")}
          className={`flex items-center justify-center gap-2 p-3.5 rounded-lg border-2 font-semibold text-sm transition-all ${
            method === "card" ? "border-[#A8D235] bg-[#A8D235]/5 text-[#2E324D]" : "border-gray-200 bg-gray-50 text-gray-500"
          }`}
        >
          <CreditCard size={18} /> Debit/Credit Card
        </button>
        <button
          type="button"
          onClick={() => onMethodChange("transfer")}
          className={`flex items-center justify-center gap-2 p-3.5 rounded-lg border-2 font-semibold text-sm transition-all ${
            method === "transfer" ? "border-[#A8D235] bg-[#A8D235]/5 text-[#2E324D]" : "border-gray-200 bg-gray-50 text-gray-500"
          }`}
        >
          <Building2 size={18} /> Bank Transfer
        </button>

        {/* Additional payment channels aren't live yet — kept here for when they are.
        <button type="button" onClick={() => onMethodChange("ussd")}>USSD</button>
        <button type="button" onClick={() => onMethodChange("pos")}>POS at KADCHMA Office</button>
        */}
      </div>

      {method === "card" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Card Number *" error={errors.cardNumber} className="sm:col-span-2">
            <input
              className="input"
              inputMode="numeric"
              maxLength={19}
              value={card.cardNumber}
              onChange={(e) => onCardChange({ cardNumber: e.target.value.replace(/[^0-9 ]/g, "") })}
              placeholder="1234 5678 9012 3456"
            />
          </FormField>
          <FormField label="Expiry Date *" error={errors.expiryDate}>
            <input
              className="input"
              maxLength={5}
              value={card.expiryDate}
              onChange={(e) => onCardChange({ expiryDate: e.target.value })}
              placeholder="MM/YY"
            />
          </FormField>
          <FormField label="CVV *" error={errors.cvv}>
            <input
              className="input"
              inputMode="numeric"
              maxLength={4}
              value={card.cvv}
              onChange={(e) => onCardChange({ cvv: e.target.value.replace(/[^0-9]/g, "") })}
              placeholder="123"
            />
          </FormField>
          <FormField label="Cardholder Name *" error={errors.cardholderName} className="sm:col-span-2">
            <input
              className="input"
              value={card.cardholderName}
              onChange={(e) => onCardChange({ cardholderName: e.target.value })}
              placeholder="Name on card"
            />
          </FormField>
        </div>
      )}

      {method === "transfer" && (
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Transfer <span className="font-bold text-[#2E324D]">{amountLabel}</span> to the account below from your own bank
            app or at any branch, then press <strong>I&apos;ve Paid — Complete Enrollment</strong>. Use your full name as the
            payment reference so we can match it.
          </p>
          <div className="rounded-xl border border-[#A8D235] bg-[#A8D235]/5 px-4">
            {accountLoading && <p className="text-sm text-gray-500 py-4">Loading account details…</p>}
            {accountError && <p className="text-sm text-[#EC3338] py-4">{accountError.message}</p>}
            {account && (
              <>
                <CopyValue label="Bank" value={account.bankName} />
                <CopyValue label="Account number" value={account.accountNumber} mono />
                <CopyValue label="Account name" value={account.accountName} />
                <CopyValue label="Amount" value={amountLabel} />
              </>
            )}
          </div>
          <p className="text-xs text-gray-500">
            Everyone pays into this one account. Only pay the exact amount shown, and keep your transfer receipt.
          </p>
        </div>
      )}
    </div>
  );
}
