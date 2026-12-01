// Which way money moved, and why. Derived from the entry, so older rows classify too.
//   Premium           in   — paid by an enrollee through self-enrollment (or entered by hand)
//   Facility payment  out  — paid to a facility for an approved claim (or entered by hand)
//   Premium refund    out  — money returned to an enrollee
export type Direction = "Incoming" | "Outgoing";
export type Source = "Self-enrollment" | "Claim payment" | "Refund" | "Manual entry";

export const flowOf = (t: { ref: string; type: string; who: string }): { direction: Direction; source: Source; claimId: string | null } => {
  const manual = t.ref.startsWith("MAN-");
  if (t.type === "Premium") return { direction: "Incoming", source: manual ? "Manual entry" : "Self-enrollment", claimId: null };
  if (t.type === "Facility payment") {
    return {
      direction: "Outgoing",
      source: manual ? "Manual entry" : "Claim payment",
      claimId: t.who.match(/\((CL-\d+)\)/)?.[1] ?? null,
    };
  }
  return { direction: "Outgoing", source: manual ? "Manual entry" : "Refund", claimId: null };
};
