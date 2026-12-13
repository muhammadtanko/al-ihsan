import { prisma } from "../connections/prisma.conn";

// What is owed to each facility right now: its approved claims that haven't been paid.
export interface DueClaim {
  id: string;
  name: string;
  kad: string;
  services: string;
  amount: number;
  linked: string;
  approvedAt: Date | null;
  approvedBy: string | null;
}

export interface DueFacility {
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  claimCount: number;
  amount: number;
  oldestApprovedAt: Date | null;
  claims: DueClaim[];
}

export async function dueByFacility(): Promise<DueFacility[]> {
  const claims = await prisma.claim.findMany({
    where: { status: "Approved" },
    include: { facility: true },
    orderBy: [{ reviewedAt: "asc" }, { id: "asc" }],
  });
  const byFacility = new Map<string, DueFacility>();
  for (const c of claims) {
    const entry =
      byFacility.get(c.facilityId) ??
      { facilityId: c.facilityId, facilityName: c.facility.name, facilityCode: c.facility.code, claimCount: 0, amount: 0, oldestApprovedAt: null, claims: [] };
    entry.claimCount += 1;
    entry.amount += c.amount;
    entry.oldestApprovedAt ??= c.reviewedAt; // oldest first, so the first one seen
    entry.claims.push({ id: c.id, name: c.name, kad: c.kad, services: c.dx, amount: c.amount, linked: c.linked, approvedAt: c.reviewedAt, approvedBy: c.reviewedBy });
    byFacility.set(c.facilityId, entry);
  }
  // Biggest amount first: that is usually what finance wants to settle first.
  return [...byFacility.values()].sort((a, b) => b.amount - a.amount || a.facilityName.localeCompare(b.facilityName));
}
