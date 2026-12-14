// End-to-end API test: walks every flow the console and the public site use.
//
//   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/al_ihsan_test?schema=public npm test
//
// `npm test` re-seeds first and refuses to run unless DATABASE_URL names a
// database ending in _test, because the tests create records.

import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "../app";
import { connectDb, disconnectDb, prisma } from "../connections/prisma.conn";
import { computeKpi } from "../utils/reviewer-kpi";

const PASSWORD = process.env.SEED_PASSWORD ?? "Console123!";
let base = "";
let server: ReturnType<ReturnType<typeof createApp>["listen"]>;

interface Res<T = any> {
  status: number;
  body: { ok: boolean; payLoad?: T; message?: string };
}

async function call<T = any>(method: string, path: string, opts: { token?: string; body?: unknown; form?: FormData } = {}): Promise<Res<T>> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let body: RequestInit["body"];
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(`${base}/api/v1${path}`, { method, headers, body });
  return { status: res.status, body: (await res.json()) as Res<T>["body"] };
}

async function login(email: string, password = PASSWORD) {
  const res = await call<{ token: string; user: any }>("POST", "/auth/login", { body: { email, password } });
  assert.equal(res.status, 200, `login ${email}: ${res.body.message}`);
  return { token: res.body.payLoad!.token, user: res.body.payLoad!.user };
}

const validEnrollment = (overrides: Record<string, unknown> = {}) => ({
  personal: { firstName: "Test", lastName: "Person", middleName: "", dateOfBirth: "1990-01-01", gender: "Female", maritalStatus: "Single" },
  contact: { email: "test.person@example.com", phone: "08030000000", address: "1 Test Road", lga: "Zaria" },
  nextOfKin: { fullName: "Next Kin", relationship: "Parent", phone: "08031111111" },
  planId: "family",
  facilityId: "F7",
  payment: { method: "card", cardNumber: "4111111111111111", expiryDate: "12/28", cvv: "123", cardholderName: "Test Person" },
  ...overrides,
});

before(async () => {
  if (!/_test(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error("Refusing to run: DATABASE_URL must name a database ending in _test");
  }
  await connectDb();
  // Claims can only cover what a code approved, so give the demo code 000466 the price-list
  // investigations the claim tests bill, plus one that isn't on the price list.
  const approved = [["INV-7-1", "FBC"], ["INV-7-2", "INV-7-2"], ["INV-5-3", "Thorax"], [null, "Home physiotherapy"]] as const;
  await prisma.codeRequestItem.createMany({
    data: approved.map(([investigationId, name], i) => ({
      id: `CR-1017-IT-${i + 2}`,
      requestId: "CR-1017",
      position: i + 1,
      investigationId,
      name,
      status: "Approved",
    })),
  });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await disconnectDb();
});

describe("authentication", () => {
  it("rejects a wrong password and unknown email with the same message", async () => {
    const a = await call("POST", "/auth/login", { body: { email: "k.suleiman@alihsan.example", password: "nope" } });
    const b = await call("POST", "/auth/login", { body: { email: "ghost@alihsan.example", password: "nope" } });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.message, b.body.message);
  });

  it("logs in, returns effective screens and never the password hash", async () => {
    const { token, user } = await login("S.Bello@alihsan.example"); // email is case-insensitive
    assert.deepEqual(user.screens, ["requests", "enrollees", "documents"]);
    assert.equal("passwordHash" in user, false);
    const me = await call("GET", "/auth/me", { token });
    assert.equal(me.body.payLoad.id, "ST-04");
  });

  it("requires a valid token on protected routes", async () => {
    assert.equal((await call("GET", "/facility")).status, 401);
    assert.equal((await call("GET", "/facility", { token: "garbage" })).status, 401);
  });
});

describe("public enrollment", () => {
  it("lists plans and enrollment facilities without logging in", async () => {
    const plans = await call("GET", "/public/plans");
    assert.deepEqual(plans.body.payLoad.map((p: any) => p.id), ["individual", "family"]);
    const facilities = await call("GET", "/public/facilities");
    assert.equal(facilities.body.payLoad.length, 12);
    assert.ok(facilities.body.payLoad.every((f: any) => f.ward && f.address));
  });

  it("enrolls someone, generates numbers, and records a premium transaction", async () => {
    const res = await call("POST", "/public/enrollment", { body: validEnrollment() });
    assert.equal(res.status, 201);
    const p = res.body.payLoad;
    assert.match(p.enrollmentNumber, /^AIH-\d{4}-\d{6}$/);
    assert.match(p.membershipNumber, /^KAD-\d{3}-\d{4}$/);
    assert.equal(p.plan.price, 57990);

    const admin = await login("k.suleiman@alihsan.example");
    const enrollees = await call("GET", "/enrollee", { token: admin.token });
    assert.ok(enrollees.body.payLoad.some((w: any) => w.source === "Website" && w.enrollmentNumber === p.enrollmentNumber && w.name === "Test Person"));
    const txns = await call("GET", "/transaction", { token: admin.token });
    assert.ok(txns.body.payLoad.some((t: any) => t.who === "Test Person" && t.amount === 57990 && t.type === "Premium"));
    const mine = enrollees.body.payLoad.find((w: any) => w.enrollmentNumber === p.enrollmentNumber);
    assert.equal(mine.kad, p.membershipNumber);
    assert.equal(mine.status, "Active");
    assert.equal(mine.planName, "Family Plan");
    assert.equal(mine.transactions[0].amount, 57990); // each person's payments ride along on /enrollee
    assert.equal(mine.dateOfBirth, "1990-01-01"); // the full form is available to staff
    assert.equal(mine.kinName, "Next Kin");
    assert.equal(mine.paymentMethod, "card");
    assert.equal(mine.amount, 57990);
    assert.ok(!JSON.stringify(mine).includes("4111")); // never any card data
    const hauwa = enrollees.body.payLoad.find((e: any) => e.source === "KADCHMA" && e.name === "Hauwa Ibrahim");
    assert.deepEqual(hauwa.transactions.map((t: any) => t.ref), ["PSK-87990"]);
  });

  it("keeps one enrollees table: both sources side by side, filterable, with status following the expiry date", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const all = (await call("GET", "/enrollee", { token: admin.token })).body.payLoad;
    assert.ok(all.some((e: any) => e.source === "KADCHMA") && all.some((e: any) => e.source === "Website"));
    assert.ok(all.every((e: any) => ["KADCHMA", "Website"].includes(e.source)));

    const kad = (await call("GET", "/enrollee?source=KADCHMA", { token: admin.token })).body.payLoad;
    assert.ok(kad.length >= 8 && kad.every((e: any) => e.source === "KADCHMA"));
    const web = (await call("GET", "/enrollee?source=Website", { token: admin.token })).body.payLoad;
    assert.ok(web.length >= 1 && web.every((e: any) => e.source === "Website" && e.enrollmentNumber && e.dateOfBirth));
    assert.equal(kad.length + web.length, all.length);
    assert.equal((await call("GET", "/enrollee?source=Nope", { token: admin.token })).status, 400);

    const byName = (n: string) => all.find((e: any) => e.name === n);
    assert.equal(byName("Amina Sadiq").status, "Expiring"); // expires within 30 days
    assert.equal(byName("Grace Danjuma").status, "Expired"); // past its expiry date
    assert.equal(byName("Zainab Lawal").status, "Pending Payment");
    assert.equal(byName("Hauwa Ibrahim").status, "Active");
    assert.equal(byName("Hauwa Ibrahim").planName, "Formal Sector Standard");
    assert.equal(byName("Hauwa Ibrahim").address, null); // KADCHMA entries carry only a few details
  });

  it("links payments to the enrollee by id, so two people with the same name never share them", async () => {
    const res = await call("POST", "/public/enrollment", {
      body: validEnrollment({
        personal: { firstName: "Hauwa", lastName: "Ibrahim", middleName: "", dateOfBirth: "1991-02-02", gender: "Female", maritalStatus: "Single" },
        contact: { email: "hauwa.web@example.com", phone: "08032222222", address: "9 Test Road", lga: "Zaria" },
        planId: "individual",
        payment: { method: "transfer" },
      }),
    });
    assert.equal(res.status, 201);
    const admin = await login("k.suleiman@alihsan.example");
    const all = (await call("GET", "/enrollee", { token: admin.token })).body.payLoad;
    const web = all.find((e: any) => e.enrollmentNumber === res.body.payLoad.enrollmentNumber);
    const kadchma = all.find((e: any) => e.source === "KADCHMA" && e.name === "Hauwa Ibrahim");
    assert.equal(web.transactions.length, 1);
    assert.equal(web.transactions[0].amount, 10650);
    assert.equal(web.paymentMethod, "transfer");
    assert.deepEqual(kadchma.transactions.map((t: any) => t.ref), ["PSK-87990"]); // not the website Hauwa's payment
    // a website member's membership number verifies requests and claims
    assert.equal((await call("GET", `/enrollee/verify/${res.body.payLoad.membershipNumber}`, { token: admin.token })).body.payLoad.verified, true);
  });

  it("validates the payload and never stores card data", async () => {
    const bad = await call("POST", "/public/enrollment", {
      body: validEnrollment({ payment: { method: "card", cardNumber: "1", expiryDate: "13/99", cvv: "1", cardholderName: "" } }),
    });
    assert.equal(bad.status, 400);
    const noFacility = await call("POST", "/public/enrollment", { body: validEnrollment({ facilityId: "F1" }) });
    assert.equal(noFacility.status, 400); // F1 isn't offered for enrollment
  });

  it("serves the single bank-transfer account, and a transfer enrollment needs no bank details", async () => {
    const account = await call("GET", "/public/payment-account");
    assert.equal(account.status, 200);
    assert.deepEqual(account.body.payLoad, { bankName: "Zenith Bank", accountNumber: "12345678908", accountName: "Alihsan Health Service", proofWhatsApp: "+2348163932113" });

    const res = await call("POST", "/public/enrollment", {
      body: validEnrollment({ contact: { email: "transfer.person@example.com", phone: "08030000001", address: "2 Test Road", lga: "Zaria" }, payment: { method: "transfer" } }),
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.payLoad.enrollmentNumber);
  });
});

describe("page access is enforced per person", () => {
  it("blocks pages a person hasn't been given", async () => {
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("GET", "/claim", { token: desk.token })).status, 403);
    assert.equal((await call("GET", "/analytics/dashboard", { token: desk.token })).status, 403);
    assert.equal((await call("GET", "/transaction", { token: desk.token })).status, 403);
    assert.equal((await call("GET", "/request", { token: desk.token })).status, 200);
  });

  it("an administrator can grant and revoke pages, taking effect immediately", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const desk = await login("s.bello@alihsan.example");

    const grant = await call("PUT", "/access/ST-04", { token: admin.token, body: { screens: ["requests", "enrollees", "claims"] } });
    assert.deepEqual(grant.body.payLoad.screens, ["requests", "claims", "enrollees"]);
    assert.equal((await call("GET", "/claim", { token: desk.token })).status, 200); // same token, new access

    // pages granted outside the role don't unlock role-gated actions
    assert.equal((await call("POST", "/claim/CL-3004/pay", { token: desk.token })).status, 403);

    const reset = await call("DELETE", "/access/ST-04", { token: admin.token });
    assert.equal(reset.body.payLoad.accessOverride, null);
    assert.equal((await call("GET", "/claim", { token: desk.token })).status, 403);
  });

  it("only people with Access Control can edit access, and admins can't lock themselves out", async () => {
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("PUT", "/access/ST-04", { token: desk.token, body: { screens: [] } })).status, 403);

    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("PUT", "/access/ST-01", { token: admin.token, body: { screens: [] } });
    assert.deepEqual(res.body.payLoad.screens, ["access", "audit"]); // an administrator always keeps these two
    await call("DELETE", "/access/ST-01", { token: admin.token });
  });
});

describe("registering users from HR / Staff", () => {
  it("registers a staff member who can log in with the role's default pages", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("POST", "/user", {
      token: admin.token,
      body: { name: "A. Musa", email: "a.musa@alihsan.example", role: "medical-officer", password: "Secret123" },
    });
    assert.equal(res.status, 201);
    assert.match(res.body.payLoad.id, /^ST-\d+$/);
    const { user } = await login("a.musa@alihsan.example", "Secret123");
    assert.deepEqual(user.screens, ["queue", "claims", "documents"]);
  });

  it("rejects a duplicate email and a facility account without a facility", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const dup = await call("POST", "/user", { token: admin.token, body: { name: "X", email: "A.MUSA@alihsan.example", role: "desk-officer", password: "Secret123" } });
    assert.equal(dup.status, 409);
    // a facility that already has a login cannot get a second one (even if the first is disabled)
    const second = await call("POST", "/user", { token: admin.token, body: { email: "second.portal@alihsan.example", role: "facility", facilityId: "F1", password: "Secret123" } });
    assert.equal(second.status, 409);
    assert.match(second.body.message ?? "", /already has a login/);
    const portal = (await call("GET", "/user", { token: admin.token })).body.payLoad.find((u: any) => u.email === "portal@alihsan.example");
    await call("PATCH", `/user/${portal.id}/status`, { token: admin.token, body: { status: "Disabled" } });
    assert.equal((await call("POST", "/user", { token: admin.token, body: { email: "second.portal@alihsan.example", role: "facility", facilityId: "F1", password: "Secret123" } })).status, 409);
    await call("PATCH", `/user/${portal.id}/status`, { token: admin.token, body: { status: "Active" } });

    const noFac = await call("POST", "/user", { token: admin.token, body: { email: "f@alihsan.example", role: "facility", password: "Secret123" } });
    assert.equal(noFac.status, 400);
  });

  it("registers a facility account linked to a facility, scoped to that facility's claims", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("POST", "/user", { token: admin.token, body: { email: "north@alihsan.example", role: "facility", facilityId: "F2", password: "Secret123" } });
    assert.equal(res.status, 201);
    assert.equal(res.body.payLoad.name, "General Hospital North");
    const north = await login("north@alihsan.example", "Secret123");
    const claims = await call("GET", "/claim", { token: north.token });
    assert.ok(claims.body.payLoad.length > 0);
    assert.ok(claims.body.payLoad.every((c: any) => c.facId === "F2"));
  });

  it("every new facility account gets Code Requests and Submit Claims by default", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("POST", "/user", { token: admin.token, body: { email: "south@alihsan.example", role: "facility", facilityId: "F4", password: "Secret123" } });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.payLoad.screens, ["requests", "facility-portal", "price-list"]);
    assert.deepEqual(res.body.payLoad.defaultScreens, ["requests", "facility-portal", "price-list"]);
    assert.equal(res.body.payLoad.accessOverride, null); // it's the default, not a custom grant
    const south = await login("south@alihsan.example", "Secret123");
    assert.deepEqual(south.user.screens, ["requests", "facility-portal", "price-list"]);
  });
});

describe("facilities and code requests", () => {
  it("a facility sees only the requests it sent or is receiving", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const all = await call("GET", "/request", { token: admin.token });
    const fac = await login("portal@alihsan.example"); // F1
    const mine = await call("GET", "/request", { token: fac.token });
    assert.equal(mine.status, 200);
    assert.ok(mine.body.payLoad.length > 0 && mine.body.payLoad.length < all.body.payLoad.length);
    assert.ok(mine.body.payLoad.every((r: any) => r.refId === "F1" || r.recvId === "F1"));
  });

  it("a facility sends a request as itself, and can't act on the desk's or reviewer's side", async () => {
    const fac = await login("portal@alihsan.example"); // F1
    const res = await call("POST", "/request", {
      token: fac.token,
      body: { name: "Own Request", kad: "KAD-104-2271", dx: "d", proc: "p", planId: "P1", refId: "F5", recvId: "F2" }, // tries to pose as F5
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.payLoad.refId, "F1"); // forced to its own facility
    assert.equal(res.body.payLoad.status, "Pending");

    const toSelf = await call("POST", "/request", {
      token: fac.token,
      body: { name: "Self", kad: "K", dx: "d", proc: "p", planId: "P1", refId: "F1", recvId: "F1" },
    });
    assert.equal(toSelf.status, 201); // the referring and receiving facility may be the same
    assert.equal(toSelf.body.payLoad.refId, "F1");
    assert.equal(toSelf.body.payLoad.recvId, "F1");

    const id = res.body.payLoad.id;
    assert.equal((await call("POST", `/request/${id}/start-review`, { token: fac.token })).status, 403);
    assert.equal((await call("POST", `/request/${id}/sent`, { token: fac.token })).status, 403);

    const north = await login("north@alihsan.example", "Secret123"); // F2 is the receiving facility
    const theirs = await call("GET", "/request", { token: north.token });
    assert.ok(theirs.body.payLoad.some((r: any) => r.id === id));
    const south = await login("south@alihsan.example", "Secret123"); // F4 has nothing to do with it
    const unrelated = await call("GET", "/request", { token: south.token });
    assert.ok(!unrelated.body.payLoad.some((r: any) => r.id === id));
  });
});

describe("disabling users", () => {
  it("a disabled user can't sign in, their live session ends, and they can be re-enabled", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const made = await call("POST", "/user", { token: admin.token, body: { name: "Temp Desk", email: "temp.desk@alihsan.example", role: "desk-officer", password: "Secret123" } });
    assert.equal(made.status, 201);
    const id = made.body.payLoad.id;
    assert.equal(made.body.payLoad.status, "Active");
    const session = await login("temp.desk@alihsan.example", "Secret123");
    assert.equal((await call("GET", "/request", { token: session.token })).status, 200);

    const off = await call("PATCH", `/user/${id}/status`, { token: admin.token, body: { status: "Disabled" } });
    assert.equal(off.status, 200);
    assert.equal(off.body.payLoad.status, "Disabled");

    const denied = await call("POST", "/auth/login", { body: { email: "temp.desk@alihsan.example", password: "Secret123" } });
    assert.equal(denied.status, 403);
    assert.match(denied.body.message ?? "", /disabled/i);
    assert.equal((await call("GET", "/request", { token: session.token })).status, 401); // the token they already held stops working

    const on = await call("PATCH", `/user/${id}/status`, { token: admin.token, body: { status: "Active" } });
    assert.equal(on.body.payLoad.status, "Active");
    assert.equal((await call("GET", "/request", { token: session.token })).status, 200);
    await login("temp.desk@alihsan.example", "Secret123");
  });

  it("guards: no self-disabling, valid statuses only, unknown users, and only people with the HR page", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    assert.equal((await call("PATCH", `/user/${admin.user.id}/status`, { token: admin.token, body: { status: "Disabled" } })).status, 400);
    assert.equal((await call("PATCH", `/user/${admin.user.id}/status`, { token: admin.token, body: { status: "Banned" } })).status, 400);
    assert.equal((await call("PATCH", `/user/NOPE/status`, { token: admin.token, body: { status: "Disabled" } })).status, 404);
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("PATCH", `/user/${admin.user.id}/status`, { token: desk.token, body: { status: "Disabled" } })).status, 403);
  });

  it("HR staff can disable staff but not an administrator", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const hr = await login("f.adamu@alihsan.example");
    await call("PUT", `/access/${hr.user.id}`, { token: admin.token, body: { screens: ["hr"] } });
    assert.equal((await call("PATCH", `/user/${admin.user.id}/status`, { token: hr.token, body: { status: "Disabled" } })).status, 403);
    const desk = await login("r.adeyemi@alihsan.example");
    assert.equal((await call("PATCH", `/user/${desk.user.id}/status`, { token: hr.token, body: { status: "On leave" } })).status, 200);
    await call("PATCH", `/user/${desk.user.id}/status`, { token: hr.token, body: { status: "Active" } });
    await call("DELETE", `/access/${hr.user.id}`, { token: admin.token });
  });
});

describe("code request flow: desk -> medical officer -> response sent", () => {
  let requestId = "";

  it("a desk officer records a request, which starts Pending", async () => {
    const desk = await login("s.bello@alihsan.example");
    const res = await call("POST", "/request", {
      token: desk.token,
      body: { name: "Flow Test", kad: "KAD-999-0001", phone: "0800", dx: "Test dx", proc: "Chest X-ray", planId: "P1", refId: "F3", recvId: "F1" },
    });
    assert.equal(res.status, 201);
    requestId = res.body.payLoad.id;
    assert.equal(res.body.payLoad.status, "Pending");
    assert.equal(res.body.payLoad.createdBy, "S. Bello (Desk Officer)");
  });

  it("flags whether the enrollee number matches a known enrollee, without needing the Enrollees page", async () => {
    const medical = await login("m.hassan@alihsan.example"); // no `enrollees` page
    const list = await call("GET", "/request", { token: medical.token });
    assert.equal(list.status, 200);
    const unknown = list.body.payLoad.find((r: any) => r.id === requestId);
    assert.equal(unknown.verified, false);
    const known = list.body.payLoad.find((r: any) => r.kad === "KAD-104-2271");
    assert.equal(known.verified, true);

    const desk = await login("s.bello@alihsan.example");
    const yes = await call("GET", "/enrollee/verify/KAD-104-2271", { token: desk.token });
    assert.equal(yes.body.payLoad.verified, true);
    const no = await call("GET", "/enrollee/verify/KAD-000-0000", { token: desk.token });
    assert.equal(no.body.payLoad.verified, false);
    assert.equal((await call("GET", "/enrollee/verify/KAD-104-2271", { token: medical.token })).status, 403);
  });

  it("looks an enrollee up by number so forms can fill in their details", async () => {
    const desk = await login("s.bello@alihsan.example");
    const hit = (await call("GET", "/enrollee/verify/kad-104-2271", { token: desk.token })).body.payLoad; // not case-sensitive
    assert.equal(hit.verified, true);
    assert.deepEqual(hit.enrollee, { kad: "KAD-104-2271", name: "Hauwa Ibrahim", phone: "0803 555 0114", planId: "P1", planName: "Formal Sector Standard", status: "Active" });

    const miss = (await call("GET", "/enrollee/verify/KAD-000-0000", { token: desk.token })).body.payLoad;
    assert.equal(miss.verified, false);
    assert.equal(miss.enrollee, null);

    // a facility account can look people up too, and gets the same details to fill its forms
    const fac = await login("portal@alihsan.example");
    const viaFacility = await call("GET", "/enrollee/verify/KAD-104-2271", { token: fac.token });
    assert.equal(viaFacility.status, 200);
    assert.equal(viaFacility.body.payLoad.enrollee.name, "Hauwa Ibrahim");
    assert.equal(viaFacility.body.payLoad.enrollee.phone, "0803 555 0114");
    assert.equal((await call("GET", "/enrollee/verify/KAD-104-2271")).status, 401);
  });

  it("a desk officer can't review or approve", async () => {
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("POST", `/request/${requestId}/start-review`, { token: desk.token })).status, 403);
  });

  it("the medical officer reviews, approves, and gets the next code in sequence", async () => {
    const doc = await login("m.hassan@alihsan.example");
    // can't skip straight to approve
    assert.equal((await call("POST", `/request/${requestId}/approve`, { token: doc.token })).status, 409);
    const started = await call("POST", `/request/${requestId}/start-review`, { token: doc.token });
    assert.equal(started.body.payLoad.status, "Under Review");
    const approved = await call("POST", `/request/${requestId}/approve`, { token: doc.token });
    assert.equal(approved.body.payLoad.status, "Approved");
    assert.match(approved.body.payLoad.code, /^0004\d\d$/);
    assert.ok(Number(approved.body.payLoad.code) >= 469);
    assert.equal((await call("POST", `/request/${requestId}/approve`, { token: doc.token })).status, 409); // not twice
  });

  it("marking the response sent logs a delivery, once", async () => {
    const desk = await login("s.bello@alihsan.example");
    const sent = await call("POST", `/request/${requestId}/sent`, { token: desk.token });
    assert.equal(sent.body.payLoad.sent, "Sent — manual");
    assert.equal((await call("POST", `/request/${requestId}/sent`, { token: desk.token })).status, 409);
    const admin = await login("k.suleiman@alihsan.example");
    const deliveries = await call("GET", "/notification/deliveries", { token: admin.token });
    assert.equal(deliveries.body.payLoad[0].tmpl, "Code approved");
  });

  it("rejection records a default reason when none is given", async () => {
    const desk = await login("s.bello@alihsan.example");
    const doc = await login("m.hassan@alihsan.example");
    const created = await call("POST", "/request", { token: desk.token, body: { name: "R", kad: "K", dx: "d", proc: "p", planId: "P2", refId: "F3", recvId: "F2" } });
    const id = created.body.payLoad.id;
    await call("POST", `/request/${id}/start-review`, { token: doc.token });
    const rejected = await call("POST", `/request/${id}/reject`, { token: doc.token, body: {} });
    assert.equal(rejected.body.payLoad.status, "Rejected");
    assert.match(rejected.body.payLoad.reason, /Not clinically justified/);
  });

  it("rejects requests that reference unknown plans or facilities", async () => {
    const desk = await login("s.bello@alihsan.example");
    const res = await call("POST", "/request", { token: desk.token, body: { name: "R", kad: "K", dx: "d", proc: "p", planId: "NOPE", refId: "F3", recvId: "F2" } });
    assert.equal(res.status, 400);
  });
});

describe("claim flow: facility -> medical officer -> admin pays", () => {
  let claimId = "";
  let items: { id: string; name: string; amount: number }[] = [];

  it("only a facility account can submit; each line defaults to the approved price", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const denied = await call("POST", "/claim", { token: admin.token, body: { name: "N", kad: "K", investigations: [{ investigationId: "INV-7-1" }] } });
    assert.equal(denied.status, 403);

    const fac = await login("portal@alihsan.example");
    const res = await call("POST", "/claim", {
      token: fac.token,
      body: { name: "Claim Test", kad: "KAD-104-2271", linked: "000466", investigations: [{ investigationId: "INV-7-1" }, { investigationId: "INV-5-3", amount: 4000 }] },
    });
    assert.equal(res.status, 201);
    const c = res.body.payLoad;
    claimId = c.id;
    items = c.investigations;
    assert.equal(c.status, "Submitted");
    assert.equal(c.facId, "F1");
    assert.equal(c.linked, "CR-1017 / 000466");
    assert.equal(c.dx, "FBC, Thorax");
    assert.deepEqual(items.map((i) => i.amount), [2625, 4000]);
    assert.equal(c.amount, 6625);
  });

  it("a facility can't add an investigation that wasn't approved on the code", async () => {
    const fac = await login("portal@alihsan.example");
    const post = (investigations: object[]) => call("POST", "/claim", { token: fac.token, body: { name: "Add Test", kad: "KAD-104-2271", linked: "000466", investigations } });
    assert.equal((await post([{ investigationId: "INV-1-1" }])).status, 400); // never requested on this code
    assert.equal((await post([{ itemId: "CR-1018-IT-1", amount: 100 }])).status, 400); // another request's item
    assert.equal((await post([{ investigationId: "INV-7-1" }, { itemId: "CR-1017-IT-2" }])).status, 400); // the same line twice
    assert.equal((await post([{ itemId: "CR-1017-IT-5" }])).status, 400); // no set price, no amount
    const typed = await post([{ itemId: "CR-1017-IT-5", amount: 1500 }]);
    assert.equal(typed.status, 201);
    assert.equal(typed.body.payLoad.dx, "Home physiotherapy");
    assert.equal(typed.body.payLoad.amount, 1500);
  });

  it("a facility sees only the approved codes it receives, and can't link anyone else's", async () => {
    const fac = await login("portal@alihsan.example"); // Ummah Mamuda (F1)
    const codes = await call("GET", "/request/codes", { token: fac.token });
    assert.equal(codes.status, 200);
    const received = codes.body.payLoad.map((c: any) => c.code);
    assert.ok(received.includes("000466"));
    assert.ok(!received.includes("000468") && !received.includes("000467")); // approved for other facilities
    assert.equal(codes.body.payLoad.find((c: any) => c.code === "000466").kad, "KAD-104-2271");

    const wrong = await call("POST", "/claim", {
      token: fac.token,
      body: { name: "X", kad: "K", linked: "000468", investigations: [{ investigationId: "INV-7-1" }] }, // approved for F2, not F1
    });
    assert.equal(wrong.status, 400);
    const unknown = await call("POST", "/claim", {
      token: fac.token,
      body: { name: "X", kad: "K", linked: "999999", investigations: [{ investigationId: "INV-7-1" }] },
    });
    assert.equal(unknown.status, 400);

    const none = await call("POST", "/claim", {
      token: fac.token,
      body: { name: "X", kad: "K", investigations: [{ investigationId: "INV-7-1" }] }, // no code: not allowed
    });
    assert.equal(none.status, 400);

    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("GET", "/request/codes", { token: desk.token })).status, 403);
  });

  it("accepts a real file upload and serves it only to people allowed to see the claim", async () => {
    const fac = await login("portal@alihsan.example");
    const form = new FormData();
    form.set("name", "Upload Test");
    form.set("kad", "KAD-1");
    form.set("linked", "000466");
    form.set("investigations", JSON.stringify([{ investigationId: "INV-7-2" }]));
    form.set("document", new Blob(["%PDF-1.4 test"], { type: "application/pdf" }), "bill.pdf");
    const res = await call("POST", "/claim", { token: fac.token, form });
    assert.equal(res.status, 201);
    const claim = res.body.payLoad;
    assert.equal(claim.docs[0].file, "bill.pdf");
    assert.equal(claim.docs[0].downloadable, true);

    const own = await fetch(`${base}/api/v1/claim/${claim.id}/document/${claim.docs[0].id}`, { headers: { Authorization: `Bearer ${fac.token}` } });
    assert.equal(own.status, 200);
    assert.equal(await own.text(), "%PDF-1.4 test");

    const anon = await fetch(`${base}/api/v1/claim/${claim.id}/document/${claim.docs[0].id}`);
    assert.equal(anon.status, 401);
    const north = await login("north@alihsan.example", "Secret123"); // a different facility
    const other = await fetch(`${base}/api/v1/claim/${claim.id}/document/${claim.docs[0].id}`, { headers: { Authorization: `Bearer ${north.token}` } });
    assert.ok(other.status === 403 || other.status === 401);
  });

  it("keeps dashes and accents in a document's name, and shows it to the reviewing medical officer", async () => {
    const fac = await login("portal@alihsan.example");
    const form = new FormData();
    form.set("name", "Name Test");
    form.set("kad", "KAD-2");
    form.set("linked", "000466");
    form.set("investigations", JSON.stringify([{ investigationId: "INV-7-2" }]));
    form.set("document", new Blob(["%PDF-1.4 x"], { type: "application/pdf" }), "Profile \u2013 r\u00e9sum\u00e9.pdf");
    const claim = (await call("POST", "/claim", { token: fac.token, form })).body.payLoad as any;
    assert.equal(claim.docs[0].file, "Profile \u2013 r\u00e9sum\u00e9.pdf");

    const med = await login("m.hassan@alihsan.example");
    const seen = ((await call("GET", "/claim", { token: med.token })).body.payLoad as any[]).find((c) => c.id === claim.id);
    assert.equal(seen.docs.length, 1);
    const file = await fetch(`${base}/api/v1/claim/${claim.id}/document/${seen.docs[0].id}`, { headers: { Authorization: `Bearer ${med.token}` } });
    assert.equal(file.status, 200);
  });

  it("rejects disallowed file types and empty investigation lists", async () => {
    const fac = await login("portal@alihsan.example");
    const form = new FormData();
    form.set("name", "N");
    form.set("kad", "K");
    form.set("linked", "000466");
    form.set("investigations", JSON.stringify([{ investigationId: "INV-7-2" }]));
    form.set("document", new Blob(["x"], { type: "application/x-msdownload" }), "virus.exe");
    assert.equal((await call("POST", "/claim", { token: fac.token, form })).status, 400);
    assert.equal((await call("POST", "/claim", { token: fac.token, body: { name: "N", kad: "K", linked: "000466", investigations: [] } })).status, 400);
  });

  it("the facility only sees its own claims", async () => {
    const fac = await login("portal@alihsan.example");
    const claims = await call("GET", "/claim", { token: fac.token });
    assert.ok(claims.body.payLoad.length >= 2);
    assert.ok(claims.body.payLoad.every((c: any) => c.facId === "F1"));
  });

  it("the medical officer edits one line and cancels another; totals follow", async () => {
    const doc = await login("m.hassan@alihsan.example");
    const edited = await call("PATCH", `/claim/${claimId}/investigation/${items[1].id}`, { token: doc.token, body: { amount: 3500 } });
    assert.equal(edited.body.payLoad.amount, 6125);

    const removed = await call("DELETE", `/claim/${claimId}/investigation/${items[0].id}`, { token: doc.token });
    assert.equal(removed.body.payLoad.amount, 3500);
    assert.equal(removed.body.payLoad.dx, "Thorax");

    // the last line can't be cancelled
    assert.equal((await call("DELETE", `/claim/${claimId}/investigation/${items[1].id}`, { token: doc.token })).status, 409);
  });

  it("the facility can't review its own claim", async () => {
    const fac = await login("portal@alihsan.example");
    assert.equal((await call("POST", `/claim/${claimId}/approve`, { token: fac.token })).status, 403);
    assert.equal((await call("PATCH", `/claim/${claimId}/investigation/${items[1].id}`, { token: fac.token, body: { amount: 1 } })).status, 403);
  });

  it("review is locked once decided; only an administrator can pay, creating a transaction", async () => {
    const doc = await login("m.hassan@alihsan.example");
    await call("POST", `/claim/${claimId}/start-review`, { token: doc.token });
    const approved = await call("POST", `/claim/${claimId}/approve`, { token: doc.token });
    assert.equal(approved.body.payLoad.status, "Approved");
    assert.equal((await call("PATCH", `/claim/${claimId}/investigation/${items[1].id}`, { token: doc.token, body: { amount: 9 } })).status, 409);

    assert.equal((await call("POST", `/claim/${claimId}/pay`, { token: doc.token })).status, 403);
    const admin = await login("k.suleiman@alihsan.example");
    const paid = await call("POST", `/claim/${claimId}/pay`, { token: admin.token });
    assert.equal(paid.body.payLoad.status, "Paid");
    assert.equal((await call("POST", `/claim/${claimId}/pay`, { token: admin.token })).status, 409);
    const txns = await call("GET", "/transaction", { token: admin.token });
    assert.ok(txns.body.payLoad.some((t: any) => t.who.includes(claimId) && t.amount === 3500 && t.type === "Facility payment"));
  });

  it("a claim can be rejected with a reason", async () => {
    const doc = await login("m.hassan@alihsan.example");
    await call("POST", "/claim/CL-3006/start-review", { token: doc.token });
    const res = await call("POST", "/claim/CL-3006/reject", { token: doc.token, body: { reason: "Not covered" } });
    assert.equal(res.body.payLoad.status, "Rejected");
    assert.equal(res.body.payLoad.reason, "Not covered");
  });
});

describe("approved claims report", () => {
  const july = "from=2026-07-01T00:00:00Z&to=2026-08-01T00:00:00Z";

  it("lists approved and paid claims with totals, newest approval first", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("GET", `/report/approved-claims?${july}`, { token: admin.token });
    assert.equal(res.status, 200);
    const { rows, totals } = res.body.payLoad;
    assert.deepEqual(rows.map((r: any) => r.id).sort(), ["CL-3001", "CL-3002"]); // Rejected / pending ones are excluded
    assert.equal(totals.count, 2);
    assert.equal(totals.amount, 95000 + 85000);
    assert.equal(totals.paidAmount, 95000);
    assert.equal(totals.awaitingPaymentAmount, 85000);
    assert.equal(totals.byFacility.length, 2);
    assert.ok(new Date(rows[0].approvedAt) >= new Date(rows[1].approvedAt));
  });

  it("filters by facility and by date range", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const f1 = await call("GET", `/report/approved-claims?${july}&facilityId=F1`, { token: admin.token });
    assert.deepEqual(f1.body.payLoad.rows.map((r: any) => r.id), ["CL-3001"]);
    assert.equal(f1.body.payLoad.totals.amount, 95000);

    const august = await call("GET", "/report/approved-claims?from=2026-08-01T00:00:00Z&to=2026-08-08T00:00:00Z", { token: admin.token });
    assert.equal(august.body.payLoad.totals.count, 0);
    assert.equal(august.body.payLoad.totals.amount, 0);

    assert.equal((await call("GET", `/report/approved-claims?facilityId=NOPE`, { token: admin.token })).status, 404);
    assert.equal((await call("GET", `/report/approved-claims?from=2026-09-01&to=2026-08-01`, { token: admin.token })).status, 400);
  });

  it("exports the same report as CSV, with a total and spreadsheet-safe cells", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await fetch(`${base}/api/v1/report/approved-claims?${july}&format=csv`, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/csv/);
    assert.match(res.headers.get("content-disposition") ?? "", /approved-claims-2026-07-01_to_2026-08-01\.csv/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]); // UTF-8 BOM so Excel reads it correctly
    const text = new TextDecoder().decode(bytes);
    assert.ok(text.includes("Claim,Enrollee,Enrollee number"));
    assert.ok(text.includes("CL-3001") && text.includes("CL-3002"));
    assert.ok(text.includes("Total approved (NGN),180000"));
  });

  it("is only for people who have the page", async () => {
    assert.equal((await call("GET", "/report/approved-claims")).status, 401);
    for (const email of ["m.hassan@alihsan.example", "s.bello@alihsan.example", "portal@alihsan.example"]) {
      const who = await login(email);
      assert.equal((await call("GET", "/report/approved-claims", { token: who.token })).status, 403, email);
    }
  });
});

describe("proof of payment on paid claims", () => {
  const authed = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });
  let claimId = "";

  it("an administrator pays with proof attached, and the facility can download it", async () => {
    const fac = await login("portal@alihsan.example");
    const made = await call("POST", "/claim", { token: fac.token, body: { name: "Proof Test", kad: "KAD-9", linked: "000466", investigations: [{ investigationId: "INV-7-1" }] } });
    claimId = made.body.payLoad.id;
    const med = await login("m.hassan@alihsan.example");
    await call("POST", `/claim/${claimId}/start-review`, { token: med.token });
    await call("POST", `/claim/${claimId}/approve`, { token: med.token });

    const admin = await login("k.suleiman@alihsan.example");
    const form = new FormData();
    form.append("proofs", new Blob(["%PDF receipt"], { type: "application/pdf" }), "receipt.pdf");
    form.append("proofs", new Blob(["PNGDATA"], { type: "image/png" }), "transfer.png");
    const paid = await call("POST", `/claim/${claimId}/pay`, { token: admin.token, form });
    assert.equal(paid.status, 200);
    assert.equal(paid.body.payLoad.status, "Paid");
    const proofs = paid.body.payLoad.docs.filter((d: any) => d.kind === "payment-proof");
    assert.deepEqual(proofs.map((d: any) => d.file).sort(), ["receipt.pdf", "transfer.png"]);
    assert.ok(proofs.every((d: any) => d.downloadable && d.uploadedBy === "K. Suleiman"));

    const download = await fetch(`${base}/api/v1/claim/${claimId}/document/${proofs.find((d: any) => d.file === "receipt.pdf").id}`, authed(fac.token));
    assert.equal(download.status, 200);
    assert.equal(await download.text(), "%PDF receipt");

    const north = await login("north@alihsan.example", "Secret123"); // another facility
    const denied = await fetch(`${base}/api/v1/claim/${claimId}/document/${proofs[0].id}`, authed(north.token));
    assert.ok(denied.status === 403 || denied.status === 401);
  });

  it("proof can be added later, only to a paid claim, only as PDF/images, and only by an administrator", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const file = (name: string, type: string) => {
      const form = new FormData();
      form.append("proofs", new Blob(["x"], { type }), name);
      return form;
    };
    const added = await call("POST", `/claim/${claimId}/payment-proof`, { token: admin.token, form: file("bank-slip.jpg", "image/jpeg") });
    assert.equal(added.status, 201);
    assert.equal(added.body.payLoad.docs.filter((d: any) => d.kind === "payment-proof").length, 3);

    assert.equal((await call("POST", `/claim/${claimId}/payment-proof`, { token: admin.token, form: file("virus.exe", "application/octet-stream") })).status, 400);
    assert.equal((await call("POST", `/claim/${claimId}/payment-proof`, { token: admin.token, form: new FormData() })).status, 400);
    assert.equal((await call("POST", `/claim/CL-3004/payment-proof`, { token: admin.token, form: file("a.pdf", "application/pdf") })).status, 409); // not paid yet

    const med = await login("m.hassan@alihsan.example");
    assert.equal((await call("POST", `/claim/${claimId}/payment-proof`, { token: med.token, form: file("a.pdf", "application/pdf") })).status, 403);
  });

  it("proof can be removed, but the claim's own supporting documents can't", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const list = await call("GET", "/claim", { token: admin.token });
    const claim = list.body.payLoad.find((c: any) => c.id === claimId);
    const proof = claim.docs.find((d: any) => d.kind === "payment-proof");
    const removed = await call("DELETE", `/claim/${claimId}/document/${proof.id}`, { token: admin.token });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.payLoad.docs.filter((d: any) => d.kind === "payment-proof").length, 2);

    const withDoc = list.body.payLoad.find((c: any) => c.docs.some((d: any) => d.kind === "supporting"));
    const supporting = withDoc.docs.find((d: any) => d.kind === "supporting");
    assert.equal((await call("DELETE", `/claim/${withDoc.id}/document/${supporting.id}`, { token: admin.token })).status, 403);
  });

  it("the approved-claims report counts the proofs", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const report = await call("GET", "/report/approved-claims", { token: admin.token });
    assert.equal(report.body.payLoad.rows.find((r: any) => r.id === claimId).paymentProofs, 2);
  });
});

describe("approved and rejected codes tied to users and facilities", () => {
  it("links every request to who recorded it and who decided it, as real accounts", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const users = (await call("GET", "/user", { token: admin.token })).body.payLoad;
    const hassan = users.find((u: any) => u.email === "m.hassan@alihsan.example");
    const bello = users.find((u: any) => u.email === "s.bello@alihsan.example");

    const res = await call("GET", `/user/${hassan.id}/codes`, { token: admin.token });
    assert.equal(res.status, 200);
    const { decided, requested } = res.body.payLoad;
    assert.ok(decided.items.length > 0 && decided.items.every((r: any) => r.reviewedById === hassan.id && ["Approved", "Rejected"].includes(r.status)));
    assert.equal(decided.stats.approved + decided.stats.rejected, decided.stats.decided);
    assert.equal(decided.stats.approvalRate, Math.round((decided.stats.approved / decided.stats.decided) * 100));
    assert.equal(decided.stats.approvalRate + decided.stats.rejectionRate, 100);
    assert.equal(requested.stats.total, 0); // a medical officer records nothing

    const desk = (await call("GET", `/user/${bello.id}/codes`, { token: admin.token })).body.payLoad;
    assert.ok(desk.requested.stats.total > 0);
    assert.ok(desk.requested.items.every((r: any) => r.createdById === bello.id));
    assert.equal(desk.decided.stats.total, 0);
    const approved = desk.requested.items.find((r: any) => r.status === "Approved");
    assert.match(approved.code, /^\d{6}$/);
    assert.ok(approved.refName && approved.recvName);
  });

  it("new decisions are linked to the person who made them", async () => {
    const desk = await login("s.bello@alihsan.example");
    const made = await call("POST", "/request", { token: desk.token, body: { name: "Link Test", kad: "KAD-LINK", dx: "d", proc: "p", planId: "P1", refId: "F3", recvId: "F2" } });
    const id = made.body.payLoad.id;
    const med = await login("m.hassan@alihsan.example");
    await call("POST", `/request/${id}/start-review`, { token: med.token });
    await call("POST", `/request/${id}/reject`, { token: med.token, body: { reason: "Not covered" } });

    const admin = await login("k.suleiman@alihsan.example");
    const mine = (await call("GET", `/user/${med.user.id}/codes`, { token: admin.token })).body.payLoad.decided;
    const row = mine.items.find((r: any) => r.id === id);
    assert.equal(row.status, "Rejected");
    assert.equal(row.reason, "Not covered");
    assert.equal(row.reviewedById, med.user.id);
    const bello = (await call("GET", `/user/${desk.user.id}/codes`, { token: admin.token })).body.payLoad.requested;
    assert.ok(bello.items.some((r: any) => r.id === id && r.createdById === desk.user.id));
  });

  it("shows a facility's approved and rejected codes with the percentages", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("GET", "/facility/F3/codes", { token: admin.token });
    assert.equal(res.status, 200);
    const { requested, received } = res.body.payLoad;
    const s = requested.stats;
    assert.ok(s.approved >= 1 && s.rejected >= 1);
    assert.equal(s.decided, s.approved + s.rejected);
    assert.equal(s.approvalRate, Math.round((s.approved / s.decided) * 100));
    assert.equal(s.approvalRate + s.rejectionRate, 100);
    assert.equal(s.total, s.pending + s.underReview + s.decided);
    assert.ok(requested.items.every((r: any) => r.refId === "F3" && ["Approved", "Rejected"].includes(r.status)));
    assert.equal(requested.items.filter((r: any) => r.status === "Approved").length, s.approved);
    assert.ok(received.items.every((r: any) => r.recvId === "F3"));

    // a facility nothing was ever decided for has no percentages, rather than 0%
    const none = (await call("GET", "/facility/F18/codes", { token: admin.token })).body.payLoad;
    assert.equal(none.requested.stats.decided, 0);
    assert.equal(none.requested.stats.approvalRate, null);
    assert.equal(none.requested.stats.rejectionRate, null);
    assert.deepEqual(none.requested.items, []);
  });

  it("is only for people with the HR / Facilities pages, and 404s unknown ids", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    assert.equal((await call("GET", "/user/NOPE/codes", { token: admin.token })).status, 404);
    assert.equal((await call("GET", "/facility/NOPE/codes", { token: admin.token })).status, 404);
    for (const email of ["m.hassan@alihsan.example", "s.bello@alihsan.example", "portal@alihsan.example"]) {
      const who = await login(email);
      assert.equal((await call("GET", "/user/ST-01/codes", { token: who.token })).status, 403, email);
      assert.equal((await call("GET", "/facility/F1/codes", { token: who.token })).status, 403, email);
    }
    assert.equal((await call("GET", "/facility/F1/codes")).status, 401);
  });
});

describe("medical-officer KPIs", () => {
  const H = 3_600_000;
  const now = new Date("2026-11-10T12:00:00Z").getTime();
  const at = (hoursAgo: number) => new Date(now - hoursAgo * H);

  it("works out counts, rates and timings exactly", () => {
    const k = computeKpi(
      [
        // created 30h ago, picked up 10h ago, decided 6h ago -> turnaround 24h, review time 4h
        { status: "Approved", createdAt: at(30), reviewStartedAt: at(10), reviewedAt: at(6) },
        // created 20h ago, decided 8h ago, no start time recorded -> turnaround 12h
        { status: "Rejected", createdAt: at(20), reviewStartedAt: null, reviewedAt: at(8) },
        // a paid claim is an approved one: created 100h ago, picked up 60h ago, decided 48h ago -> 52h / 12h
        { status: "Paid", createdAt: at(100), reviewStartedAt: at(60), reviewedAt: at(48) },
        // still with them: picked up 5h ago
        { status: "Under Review", createdAt: at(9), reviewStartedAt: at(5), reviewedAt: null },
      ],
      now,
    );
    assert.equal(k.decided, 3);
    assert.equal(k.approved, 2);
    assert.equal(k.rejected, 1);
    assert.equal(k.approvalRate, 67);
    assert.equal(k.underReview, 1);
    assert.equal(k.oldestUnderReviewHours, 5);
    assert.deepEqual(k.turnaround, { sample: 3, avgHours: 29.3, medianHours: 24, fastestHours: 12, slowestHours: 52 });
    assert.deepEqual(k.reviewTime, { sample: 2, avgHours: 8, medianHours: 8, fastestHours: 4, slowestHours: 12 }); // the rejected one has no start time
    assert.equal(k.within24hRate, 67); // 24h and 12h are within a day, 52h is not
    assert.equal(k.last7Days, 3);
    assert.equal(k.daily.length, 14);
    assert.equal(k.daily.reduce((a, d) => a + d.count, 0), 3);
  });

  it("has no figures, rather than zeros, before anything is decided", () => {
    const k = computeKpi([], now);
    assert.equal(k.decided, 0);
    assert.equal(k.approvalRate, null);
    assert.equal(k.within24hRate, null);
    assert.equal(k.turnaround.avgHours, null);
    assert.equal(k.reviewTime.sample, 0);
    assert.equal(k.oldestUnderReviewHours, null);
  });

  it("records when review starts, so a new decision has a review time", async () => {
    const desk = await login("s.bello@alihsan.example");
    const made = await call("POST", "/request", { token: desk.token, body: { name: "KPI Test", kad: "KAD-KPI", dx: "d", proc: "p", planId: "P1", refId: "F3", recvId: "F2" } });
    const id = made.body.payLoad.id;
    const med = await login("m.hassan@alihsan.example");
    const admin = await login("k.suleiman@alihsan.example");
    const before = (await call("GET", `/user/${med.user.id}/kpi`, { token: admin.token })).body.payLoad.codes;
    await call("POST", `/request/${id}/start-review`, { token: med.token });
    await new Promise((r) => setTimeout(r, 30));
    await call("POST", `/request/${id}/approve`, { token: med.token });
    const after = (await call("GET", `/user/${med.user.id}/kpi`, { token: admin.token })).body.payLoad.codes;
    assert.equal(after.decided, before.decided + 1);
    assert.equal(after.approved, before.approved + 1);
    assert.equal(after.reviewTime.sample, before.reviewTime.sample + 1);
    assert.ok(after.last7Days >= 1);
    assert.equal(after.daily[13].count >= 1, true); // decided today
  });

  it("agrees with the codes list, covers claims too, and lines the officers up on the dashboard", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const med = await login("m.hassan@alihsan.example");
    const kpi = (await call("GET", `/user/${med.user.id}/kpi`, { token: admin.token })).body.payLoad;
    const codes = (await call("GET", `/user/${med.user.id}/codes`, { token: admin.token })).body.payLoad.decided.stats;
    assert.equal(kpi.codes.decided, codes.decided);
    assert.equal(kpi.codes.approved, codes.approved);
    assert.equal(kpi.codes.approvalRate, codes.approvalRate);
    assert.ok(kpi.claims.decided > 0); // claims decided by this officer count too

    const team = (await call("GET", "/analytics/reviewers", { token: admin.token })).body.payLoad;
    const row = team.find((r: any) => r.id === med.user.id);
    assert.equal(row.name, "Dr. M. Hassan");
    assert.equal(row.codes.decided, kpi.codes.decided);
    assert.ok(team.every((r: any) => r.role === "medical-officer" || r.codes.decided + r.claims.decided > 0));
  });

  it("is for HR / the dashboard only, and 404s unknown people", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    assert.equal((await call("GET", "/user/NOPE/kpi", { token: admin.token })).status, 404);
    for (const email of ["m.hassan@alihsan.example", "s.bello@alihsan.example", "portal@alihsan.example"]) {
      const who = await login(email);
      assert.equal((await call("GET", "/user/ST-02/kpi", { token: who.token })).status, 403, email);
      assert.equal((await call("GET", "/analytics/reviewers", { token: who.token })).status, 403, email);
    }
    assert.equal((await call("GET", "/analytics/reviewers")).status, 401);
  });
});

describe("investigation prices", () => {
  it("everyone signed in can read the tariff; only admins with the page can edit it", async () => {
    const fac = await login("portal@alihsan.example");
    const list = await call("GET", "/investigation", { token: fac.token });
    assert.equal(list.body.payLoad.length, 35);
    assert.equal((await call("PUT", "/investigation/INV-7-1", { token: fac.token, body: { approved: 1 } })).status, 403);

    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("PUT", "/investigation/INV-7-1", { token: admin.token, body: { approved: 3000, baseline: 1600 } });
    assert.equal(res.body.payLoad.approved, 3000);
    assert.equal((await call("PUT", "/investigation/INV-7-1", { token: admin.token, body: {} })).status, 400);
    assert.equal((await call("PUT", "/investigation/NOPE", { token: admin.token, body: { approved: 1 } })).status, 404);

    // new claims pick up the new price, old ones keep their snapshot
    const newClaim = await call("POST", "/claim", { token: fac.token, body: { name: "P", kad: "K", linked: "000466", investigations: [{ investigationId: "INV-7-1" }] } });
    assert.equal(newClaim.body.payLoad.amount, 3000);
  });
});

describe("audit trail", () => {
  it("records who did what for the actions taken earlier in this run", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const all = await call("GET", "/audit?pageSize=200", { token: admin.token });
    assert.equal(all.status, 200);
    const actions = new Set(all.body.payLoad.rows.map((r: any) => r.action));
    for (const a of [
      "auth.login", "auth.login_failed", "enrollment.create", "user.register", "user.disable", "user.enable", "access.set", "access.reset",
      "request.create", "request.approve", "request.reject", "request.mark_sent", "claim.create", "claim.start_review", "claim.approve",
      "claim.edit_line", "claim.pay", "claim.proof_add", "claim.proof_remove", "claim.document_download", "investigation.update",
    ]) {
      assert.ok(actions.has(a), `missing audit action ${a}`);
    }
    const approval = all.body.payLoad.rows.find((r: any) => r.action === "claim.approve");
    assert.equal(approval.actorName, "Dr. M. Hassan");
    assert.equal(approval.actorRole, "medical-officer");
    assert.equal(approval.entityType, "claim");
    assert.match(approval.summary, /Approved claim CL-\d+ .* — ₦/);
    const web = all.body.payLoad.rows.find((r: any) => r.action === "enrollment.create");
    assert.equal(web.actorName, "Website visitor");
    assert.equal(web.actorId, null);
  });

  it("records adding a facility and a manual transaction", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    await call("POST", "/facility", { token: admin.token, body: { name: "Audit Test Clinic", tier: "Primary" } });
    await call("POST", "/transaction", { token: admin.token, body: { who: "Audit Person", amount: 1234, type: "Premium" } });
    const rows = (await call("GET", "/audit?pageSize=10", { token: admin.token })).body.payLoad.rows;
    assert.ok(rows.some((r: any) => r.action === "transaction.record" && /₦1,234/.test(r.summary) && /Audit Person/.test(r.summary)));
    assert.ok(rows.some((r: any) => r.action === "facility.add" && /Audit Test Clinic/.test(r.summary)));
  });

  it("filters by person, area, action, record, text and date", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const get = async (qs: string) => (await call("GET", `/audit?pageSize=200&${qs}`, { token: admin.token })).body.payLoad;

    const med = (await call("GET", "/user", { token: admin.token })).body.payLoad.find((u: any) => u.email === "m.hassan@alihsan.example");
    const byActor = await get(`actorId=${med.id}`);
    assert.ok(byActor.rows.length > 0 && byActor.rows.every((r: any) => r.actorId === med.id));

    const claims = await get("entityType=claim");
    assert.ok(claims.rows.length > 0 && claims.rows.every((r: any) => r.entityType === "claim"));

    const pays = await get("action=claim.pay");
    assert.ok(pays.rows.length > 0 && pays.rows.every((r: any) => r.action === "claim.pay"));

    const one = pays.rows[0].entityId;
    const byRecord = await get(`entityId=${one}`);
    assert.ok(byRecord.rows.length >= 2 && byRecord.rows.every((r: any) => r.entityId === one));

    const search = await get("q=audit%20person");
    assert.ok(search.rows.length >= 1 && search.rows.every((r: any) => /audit person/i.test(r.summary)));
    assert.equal((await get("q=zzz-nothing-matches-this")).total, 0);

    const future = await get("from=2099-01-01T00:00:00Z");
    assert.equal(future.total, 0);
    const past = await get("to=2000-01-01T00:00:00Z");
    assert.equal(past.total, 0);
    const today = await get(`from=${new Date(Date.now() - 86_400_000).toISOString()}&to=${new Date(Date.now() + 86_400_000).toISOString()}`);
    assert.equal(today.total, (await get("")).total);

    assert.equal((await call("GET", "/audit?from=2026-09-01&to=2026-08-01", { token: admin.token })).status, 400);

    const both = await get(`actorId=${med.id}&entityType=request`);
    assert.ok(both.rows.every((r: any) => r.actorId === med.id && r.entityType === "request"));
  });

  it("pages newest first, and offers the filter options", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const p1 = (await call("GET", "/audit?pageSize=5&page=1", { token: admin.token })).body.payLoad;
    const p2 = (await call("GET", "/audit?pageSize=5&page=2", { token: admin.token })).body.payLoad;
    assert.equal(p1.rows.length, 5);
    assert.equal(p1.pages, Math.ceil(p1.total / 5));
    assert.ok(p1.rows.every((r: any) => !p2.rows.some((x: any) => x.id === r.id)));
    const times = p1.rows.map((r: any) => new Date(r.at).getTime());
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
    assert.ok(new Date(p1.rows[4].at) >= new Date(p2.rows[0].at));

    const options = (await call("GET", "/audit/options", { token: admin.token })).body.payLoad;
    assert.ok(options.actors.some((a: any) => a.name === "K. Suleiman"));
    assert.ok(options.actions.includes("claim.approve"));
    assert.ok(options.entityTypes.includes("claim") && options.entityTypes.includes("user"));
  });

  it("never stores passwords, card numbers or hashes", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    await call("POST", "/auth/login", { body: { email: "k.suleiman@alihsan.example", password: "TotallyWrongPassword1" } });
    const all = (await call("GET", "/audit?pageSize=200", { token: admin.token })).body.payLoad.rows;
    const text = JSON.stringify(all);
    assert.ok(!text.includes("TotallyWrongPassword1"));
    assert.ok(!text.includes("Secret123"));
    assert.ok(!text.includes("4111111111111111") && !text.includes("4111 1111"));
    assert.ok(!text.includes("$2a$") && !text.includes("$2b$"));
    const failed = all.find((r: any) => r.action === "auth.login_failed" && /k\.suleiman/.test(r.summary));
    assert.ok(failed);
    assert.ok(all.some((r: any) => r.action === "auth.login_blocked" && /disabled/.test(r.summary))); // the earlier disabled-user test
  });

  it("is only for people with the Audit Log page, and is read-only", async () => {
    assert.equal((await call("GET", "/audit")).status, 401);
    for (const email of ["m.hassan@alihsan.example", "s.bello@alihsan.example", "f.adamu@alihsan.example", "portal@alihsan.example"]) {
      const who = await login(email);
      assert.equal((await call("GET", "/audit", { token: who.token })).status, 403, email);
      assert.equal((await call("GET", "/audit/options", { token: who.token })).status, 403, email);
    }
    const admin = await login("k.suleiman@alihsan.example");

    // It can't be handed to anyone else — not by an administrator, not even for HR.
    const hr = await login("f.adamu@alihsan.example");
    const grant = await call("PUT", `/access/${hr.user.id}`, { token: admin.token, body: { screens: ["hr", "audit"] } });
    assert.equal(grant.status, 400);
    assert.match(grant.body.message ?? "", /administrators only/);
    assert.equal((await call("GET", "/audit", { token: hr.token })).status, 403);
    assert.ok(!(await login("f.adamu@alihsan.example")).user.screens.includes("audit"));
    // and an administrator always keeps it
    assert.ok(admin.user.screens.includes("audit"));
    const stripped = await call("PUT", `/access/${admin.user.id}`, { token: admin.token, body: { screens: ["dashboard"] } });
    assert.ok(stripped.body.payLoad.screens.includes("audit") && stripped.body.payLoad.screens.includes("access"));
    await call("DELETE", `/access/${admin.user.id}`, { token: admin.token });

    const first = (await call("GET", "/audit?pageSize=1", { token: admin.token })).body.payLoad.rows[0];
    for (const method of ["PUT", "PATCH", "DELETE", "POST"]) {
      const res = await call(method, `/audit/${first.id}`, { token: admin.token, body: {} });
      assert.ok([404, 405].includes(res.status), `${method} /audit/:id should not exist`);
    }
    assert.equal((await call("DELETE", "/audit", { token: admin.token })).status, 404);
  });

  it("exports the filtered view as CSV, and the export itself is recorded", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await fetch(`${base}/api/v1/audit?format=csv&entityType=claim`, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /text\/csv/);
    assert.match(res.headers.get("content-disposition") ?? "", /audit-log.*\.csv/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes);
    assert.ok(text.includes("When (UTC),Who,Role,Action,Area,Record,Details,IP address"));
    assert.ok(text.includes("claim.approve"));
    assert.ok(!text.includes(",user.register,")); // only the claim area was exported
    const log = (await call("GET", "/audit?action=audit.export", { token: admin.token })).body.payLoad;
    assert.ok(log.total >= 1);
    assert.match(log.rows[0].summary, /Exported \d+ audit log entr/);
  });
});

describe("code requests with several investigations", () => {
  const request = (items: unknown) => ({ name: "Multi Test", kad: "KAD-MULTI", dx: "d", planId: "P1", refId: "F3", recvId: "F1", items });
  const three = [{ investigationId: "INV-7-1" }, { investigationId: "INV-7-2" }, { name: "Home physiotherapy" }];

  const underReview = async () => {
    const desk = await login("s.bello@alihsan.example");
    const med = await login("m.hassan@alihsan.example");
    const made = await call("POST", "/request", { token: desk.token, body: request(three) });
    assert.equal(made.status, 201);
    const r = made.body.payLoad;
    assert.equal((await call("POST", `/request/${r.id}/start-review`, { token: med.token })).status, 200);
    return { med, r };
  };

  it("records each investigation, taking names from the price list", async () => {
    const { r } = await underReview();
    assert.equal(r.items.length, 3);
    assert.ok(r.items.every((i: any) => i.status === "Pending"));
    assert.equal(r.items[2].name, "Home physiotherapy");
    assert.equal(r.items[2].investigationId, null);
    assert.equal(r.proc, r.items.map((i: any) => i.name).join(", "));

    const desk = await login("s.bello@alihsan.example");
    for (const bad of [[], [{ investigationId: "NOPE" }], [{ investigationId: "INV-7-1" }, { investigationId: "INV-7-1" }], [{}]]) {
      assert.equal((await call("POST", "/request", { token: desk.token, body: request(bad) })).status, 400, JSON.stringify(bad));
    }
  });

  it("approves some and rejects others, and only the approved ones can be claimed", async () => {
    const { med, r } = await underReview();
    const [a, b, c] = r.items;
    const url = `/request/${r.id}/approve`;
    // Every investigation needs a decision, and at least one must be approved.
    assert.equal((await call("POST", url, { token: med.token, body: { items: [{ id: a.id, approved: true }] } })).status, 400);
    const none = r.items.map((i: any) => ({ id: i.id, approved: false }));
    assert.equal((await call("POST", url, { token: med.token, body: { items: none } })).status, 400);

    const done = await call("POST", url, {
      token: med.token,
      body: { items: [{ id: a.id, approved: true }, { id: b.id, approved: false, reason: "Not indicated" }, { id: c.id, approved: true }] },
    });
    assert.equal(done.status, 200);
    const out = done.body.payLoad;
    assert.equal(out.status, "Approved");
    assert.match(out.code, /^\d{6}$/);
    assert.deepEqual(out.items.map((i: any) => i.status), ["Approved", "Rejected", "Approved"]);
    assert.equal(out.items[1].reason, "Not indicated");

    const fac = await login("portal@alihsan.example");
    const mine = (await call("GET", "/request/codes", { token: fac.token })).body.payLoad.find((x: any) => x.code === out.code);
    assert.equal(mine.proc, `${a.name}, ${c.name}`);
    assert.equal(mine.items.length, 3);

    const claim = (investigationId: string) =>
      call("POST", "/claim", { token: fac.token, body: { name: "Multi Test", kad: "KAD-MULTI", linked: out.code, investigations: [{ investigationId }] } });
    const refused = await claim("INV-7-2");
    assert.equal(refused.status, 400);
    assert.match(refused.body.message!, /was not approved on code/);
    assert.equal((await claim("INV-7-1")).status, 201);
  });

  it("approving without a list approves everything; rejecting rejects everything with its reasons", async () => {
    const first = await underReview();
    const all = await call("POST", `/request/${first.r.id}/approve`, { token: first.med.token });
    assert.ok(all.body.payLoad.items.every((i: any) => i.status === "Approved"));

    const second = await underReview();
    const rejected = await call("POST", `/request/${second.r.id}/reject`, {
      token: second.med.token,
      body: { items: [{ id: second.r.items[0].id, reason: "Duplicate" }] },
    });
    assert.equal(rejected.status, 200);
    const out = rejected.body.payLoad;
    assert.equal(out.status, "Rejected");
    assert.equal(out.code, null);
    assert.ok(out.items.every((i: any) => i.status === "Rejected"));
    assert.equal(out.items[0].reason, "Duplicate");
    assert.equal(out.reason, `${second.r.items[0].name}: Duplicate`);
  });
});

describe("changing a password", () => {
  const sign = (email: string, password: string) => call("POST", "/auth/login", { body: { email, password } });

  it("lets only an administrator set someone's password, ending their old sessions", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const hr = await login("f.adamu@alihsan.example"); // has the HR page, but isn't an administrator
    const desk = await login("r.adeyemi@alihsan.example");
    const list = await call("GET", "/user", { token: admin.token });
    const target = (list.body.payLoad as any[]).find((u) => u.email === "r.adeyemi@alihsan.example");
    const url = `/user/${target.id}/password`;

    assert.equal((await call("PATCH", url, { token: hr.token, body: { password: "NewPass123" } })).status, 403);
    assert.equal((await call("PATCH", url, { body: { password: "NewPass123" } })).status, 401);
    assert.equal((await call("PATCH", url, { token: admin.token, body: { password: "123" } })).status, 400);
    assert.equal((await call("PATCH", url, { token: admin.token, body: { password: "x".repeat(73) } })).status, 400);
    assert.equal((await call("PATCH", "/user/NOPE/password", { token: admin.token, body: { password: "NewPass123" } })).status, 404);

    const done = await call("PATCH", url, { token: admin.token, body: { password: "NewPass123" } });
    assert.equal(done.status, 200);
    assert.equal(done.body.payLoad.token, null);
    assert.ok(!JSON.stringify(done.body).includes("passwordHash"));
    assert.equal((await call("GET", "/auth/me", { token: desk.token })).status, 401); // signed out
    assert.equal((await sign(target.email, "Console123!")).status, 401);
    const again = await sign(target.email, "NewPass123");
    assert.equal(again.status, 200);
    assert.equal((await call("GET", "/auth/me", { token: (again.body.payLoad as any).token })).status, 200);

    const log = await call("GET", "/audit?action=user.password_change", { token: admin.token });
    assert.ok(log.body.payLoad.rows.length >= 1);
    assert.ok(!JSON.stringify(log.body).includes("NewPass123"));
  });

  it("keeps an administrator signed in after changing their own", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const me = (await call("GET", "/auth/me", { token: admin.token })).body.payLoad as any;
    const done = await call("PATCH", `/user/${me.id}/password`, { token: admin.token, body: { password: "Mine12345" } });
    assert.equal(done.status, 200);
    assert.equal((await call("GET", "/auth/me", { token: admin.token })).status, 401);
    const fresh = done.body.payLoad.token;
    assert.equal((await call("GET", "/auth/me", { token: fresh })).status, 200);
    // Put it back: the rest of the suite signs in with the seed password.
    assert.equal((await call("PATCH", `/user/${me.id}/password`, { token: fresh, body: { password: "Console123!" } })).status, 200);
  });
});

describe("staff documents", () => {
  const PDF = Buffer.from("%PDF-1.4 staff handbook");
  const upload = (token: string, fields: Record<string, string>, files: [Buffer | string, string, string?][] = [[PDF, "handbook.pdf", "application/pdf"]]) => {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.set(k, v));
    files.forEach(([bytes, name, type]) => form.append("files", new Blob([bytes as any], { type: type ?? "application/octet-stream" }), name));
    return call("POST", "/document", { token, form });
  };
  const ids = async (token: string) => ((await call("GET", "/document", { token })).body.payLoad as any[]).map((d) => d.id);
  let everyone = "";
  let selected = "";

  // Earlier tests change who can open which page; start from each role's own pages.
  before(async () => {
    const admin = await login("k.suleiman@alihsan.example");
    for (const id of ["ST-01", "ST-02", "ST-03", "ST-04", "ST-06", "ST-07"]) await call("DELETE", `/access/${id}`, { token: admin.token });
  });

  it("is uploaded by administrators and HR staff only, and a document for all staff reaches every staff login", async () => {
    const hr = await login("f.adamu@alihsan.example");
    const desk = await login("s.bello@alihsan.example");
    const med = await login("m.hassan@alihsan.example");
    assert.equal((await upload(desk.token, { title: "Nope" })).status, 403);
    assert.equal((await upload(med.token, { title: "Nope" })).status, 403);

    const made = await upload(hr.token, { title: "Staff handbook", category: "Policy", description: "Read this first", audience: "everyone" });
    assert.equal(made.status, 201);
    const d = made.body.payLoad;
    everyone = d.id;
    assert.match(d.id, /^DOC-\d+$/);
    assert.deepEqual([d.category, d.audience, d.canManage, d.files[0].name], ["Policy", "everyone", true, "handbook.pdf"]);

    for (const who of [desk, med, hr, await login("k.suleiman@alihsan.example")]) assert.ok((await ids(who.token)).includes(everyone));
    const fac = await login("portal@alihsan.example");
    assert.equal((await call("GET", "/document", { token: fac.token })).status, 403); // facility accounts don't have the page
    assert.equal((await call("GET", "/document")).status, 401);
  });

  it("can be shared with selected people only, who alone can open it", async () => {
    const hr = await login("f.adamu@alihsan.example");
    const admin = await login("k.suleiman@alihsan.example");
    const users = (await call("GET", "/user", { token: admin.token })).body.payLoad as any[];
    const idOf = (email: string) => users.find((u) => u.email === email).id;
    const bello = await login("s.bello@alihsan.example");
    const adeyemi = await login("l.yusuf@alihsan.example");
    const med = await login("m.hassan@alihsan.example");

    const people = (await call("GET", "/document/people", { token: hr.token })).body.payLoad as any[];
    assert.ok(people.length >= 6 && people.every((p) => p.role !== "facility"));
    assert.equal((await call("GET", "/document/people", { token: bello.token })).status, 403);

    const made = await upload(hr.token, { title: "Salary scale", category: "Contract", audience: "selected", recipientIds: JSON.stringify([idOf("s.bello@alihsan.example")]) },
      [[PDF, "scale.pdf", "application/pdf"], ["a,b\n1,2", "scale.csv", "text/csv"]]);
    assert.equal(made.status, 201);
    selected = made.body.payLoad.id;
    assert.equal(made.body.payLoad.files.length, 2);
    assert.deepEqual(made.body.payLoad.recipients.map((r: any) => r.name), ["S. Bello"]);

    assert.ok((await ids(bello.token)).includes(selected));
    assert.ok(!(await ids(adeyemi.token)).includes(selected));
    assert.ok(!(await ids(med.token)).includes(selected));
    assert.ok((await ids(hr.token)).includes(selected)); // the uploader
    assert.ok((await ids(admin.token)).includes(selected)); // administrators see everything

    const fileId = made.body.payLoad.files[0].id;
    const get = (token: string) => fetch(`${base}/api/v1/document/${selected}/file/${fileId}`, { headers: { Authorization: `Bearer ${token}` } });
    const ok = await get(bello.token);
    assert.equal(ok.status, 200);
    assert.deepEqual(Buffer.from(await ok.arrayBuffer()), PDF);
    assert.equal((await get(adeyemi.token)).status, 404); // not theirs: it doesn't even admit to existing
    assert.equal((await fetch(`${base}/api/v1/document/${selected}/file/${fileId}`)).status, 401);
    const log = (await call("GET", "/audit?action=document.download", { token: admin.token })).body.payLoad.rows as any[];
    assert.ok(log.some((r) => r.entityId === selected && r.actorName === "S. Bello"));

    // the list of people it is shared with is for those who manage it
    assert.deepEqual(((await call("GET", "/document", { token: bello.token })).body.payLoad as any[]).find((d) => d.id === selected).recipients, []);
  });

  it("refuses bad uploads: disguised files, none, too many, no audience, facility accounts as recipients", async () => {
    const hr = await login("f.adamu@alihsan.example");
    assert.equal((await upload(hr.token, { title: "x" }, [["<script>alert(1)</script>", "evil.pdf", "application/pdf"]])).status, 400);
    assert.equal((await upload(hr.token, { title: "x" }, [[Buffer.from([0x4d, 0x5a, 0, 0]), "tool.exe", "application/x-msdownload"]])).status, 400);
    assert.equal((await upload(hr.token, { title: "x" }, [])).status, 400);
    const six = Array.from({ length: 6 }, (_, i) => [PDF, `f${i}.pdf`, "application/pdf"] as [Buffer, string, string]);
    assert.equal((await upload(hr.token, { title: "x" }, six)).status, 400);
    assert.equal((await upload(hr.token, { title: "" })).status, 400);
    assert.equal((await upload(hr.token, { title: "x", audience: "selected", recipientIds: "[]" })).status, 400);
    const admin = await login("k.suleiman@alihsan.example");
    const fac = ((await call("GET", "/user", { token: admin.token })).body.payLoad as any[]).find((u) => u.role === "facility");
    assert.equal((await upload(hr.token, { title: "x", audience: "selected", recipientIds: JSON.stringify([fac.id]) })).status, 400);
  });

  it("can be re-shared or deleted by the uploader or an administrator, but not by a reader", async () => {
    const hr = await login("f.adamu@alihsan.example");
    const admin = await login("k.suleiman@alihsan.example");
    const bello = await login("s.bello@alihsan.example");
    const adeyemi = await login("l.yusuf@alihsan.example");

    assert.equal((await call("PATCH", `/document/${selected}`, { token: bello.token, body: { audience: "everyone" } })).status, 403); // can read it, can't change it
    assert.equal((await call("PATCH", `/document/${selected}`, { token: adeyemi.token, body: { title: "x" } })).status, 404); // can't even see it

    const shared = await call("PATCH", `/document/${selected}`, { token: hr.token, body: { audience: "everyone", title: "Salary scale 2027" } });
    assert.equal(shared.status, 200);
    assert.deepEqual([shared.body.payLoad.title, shared.body.payLoad.audience, shared.body.payLoad.recipients], ["Salary scale 2027", "everyone", []]);
    assert.ok((await ids(adeyemi.token)).includes(selected));

    assert.equal((await call("PATCH", `/document/${selected}`, { token: admin.token, body: { audience: "selected", recipientIds: [] } })).status, 400);
    const users = (await call("GET", "/user", { token: admin.token })).body.payLoad as any[];
    const back = await call("PATCH", `/document/${selected}`, { token: admin.token, body: { audience: "selected", recipientIds: [users.find((u) => u.email === "m.hassan@alihsan.example").id] } });
    assert.deepEqual(back.body.payLoad.recipients.map((r: any) => r.name), ["Dr. M. Hassan"]);
    assert.ok(!(await ids(adeyemi.token)).includes(selected));

    const csv = await (await fetch(`${base}/api/v1/export/documents`, { method: "POST", headers: { Authorization: `Bearer ${adeyemi.token}`, "Content-Type": "application/json" }, body: "{}" })).text();
    assert.ok(csv.includes("Staff handbook") && !csv.includes("Salary scale")); // an export holds only what the person may see

    assert.equal((await call("DELETE", `/document/${selected}`, { token: bello.token })).status, 404);
    assert.equal((await call("DELETE", `/document/${selected}`, { token: hr.token })).status, 200);
    assert.ok(!(await ids(admin.token)).includes(selected));
    assert.equal((await call("DELETE", `/document/${everyone}`, { token: admin.token })).status, 200); // an administrator can remove anyone's
  });
});

describe("collated payments to facilities", () => {
  const PDF = Buffer.from("%PDF-1.4 transfer receipt");
  const pay = (token: string, fields: Record<string, string>, proofs: [Buffer, string][] = []) => {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.set(k, v));
    proofs.forEach(([bytes, name]) => form.append("proofs", new Blob([bytes as any], { type: "application/pdf" }), name));
    return call("POST", "/payment", { token, form });
  };
  const approvedClaim = async (amountLine: string) => {
    const fac = await login("portal@alihsan.example"); // Ummah Mamuda (F1)
    const med = await login("m.hassan@alihsan.example");
    const made = await call("POST", "/claim", { token: fac.token, body: { name: "Pay Test", kad: "KAD-PAY", linked: "000466", investigations: [{ investigationId: amountLine }] } });
    assert.equal(made.status, 201);
    const id = made.body.payLoad.id;
    await call("POST", `/claim/${id}/start-review`, { token: med.token });
    assert.equal((await call("POST", `/claim/${id}/approve`, { token: med.token })).status, 200);
    return made.body.payLoad as { id: string; amount: number };
  };

  it("totals what each facility is owed, and only people with the Payments page see it", async () => {
    const fin = await login("j.obi@alihsan.example");
    assert.deepEqual(fin.user.screens, ["transactions", "approved-claims", "documents", "payments"]);
    const [a, b, c] = [await approvedClaim("INV-7-1"), await approvedClaim("INV-7-2"), await approvedClaim("INV-5-3")];
    const due = (await call("GET", "/payment/due", { token: fin.token })).body.payLoad;
    const f1 = due.facilities.find((f: any) => f.facilityId === "F1");
    assert.deepEqual(f1.claims.map((x: any) => x.id).slice(-3), [a.id, b.id, c.id]);
    assert.equal(f1.amount, f1.claims.reduce((t: number, x: any) => t + x.amount, 0));
    assert.equal(f1.claimCount, f1.claims.length);
    assert.equal(due.totals.amount, due.facilities.reduce((t: number, f: any) => t + f.amount, 0));
    assert.ok(due.facilities.every((f: any, i: number, all: any[]) => i === 0 || all[i - 1].amount >= f.amount)); // biggest first

    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("GET", "/payment/due", { token: desk.token })).status, 403);
    const fac = await login("portal@alihsan.example");
    assert.equal((await call("GET", "/payment/due", { token: fac.token })).status, 403);
  });

  it("pays the chosen claims in one payment, with one proof copied to each", async () => {
    const fin = await login("j.obi@alihsan.example");
    const admin = await login("k.suleiman@alihsan.example");
    const before = (await call("GET", "/payment/due", { token: fin.token })).body.payLoad.facilities.find((f: any) => f.facilityId === "F1");
    const [x, y] = before.claims.slice(-2); // the last two approved for F1
    const total = x.amount + y.amount;
    const fields = (over: Record<string, string> = {}) => ({ facilityId: "F1", claimIds: JSON.stringify([x.id, y.id]), expectedTotal: String(total), reference: "TRF-001", note: "Week 49", ...over });

    assert.equal((await pay(fin.token, fields({ expectedTotal: String(total + 1) }))).status, 409); // amounts changed
    assert.equal((await pay(fin.token, fields({ claimIds: JSON.stringify([x.id, "CL-3002"]) }))).status, 409); // another facility's
    assert.equal((await pay(fin.token, fields({ claimIds: "[]" }))).status, 400);
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await pay(desk.token, fields())).status, 403);

    const made = await pay(fin.token, fields(), [[PDF, "receipt.pdf"]]);
    assert.equal(made.status, 201);
    const p = made.body.payLoad;
    assert.match(p.id, /^PAY-\d+$/);
    assert.deepEqual([p.amount, p.claimCount, p.reference, p.paidBy], [total, 2, "TRF-001", "J. Obi"]);

    const claims = (await call("GET", "/claim", { token: admin.token })).body.payLoad as any[];
    for (const id of [x.id, y.id]) {
      const c = claims.find((k) => k.id === id);
      assert.equal(c.status, "Paid");
      assert.equal(c.docs.filter((d: any) => d.kind === "payment-proof").length, 1);
    }
    // each claim has its own copy of the proof, so removing one doesn't break the other
    const proofOf = (id: string) => claims.find((k) => k.id === id).docs.find((d: any) => d.kind === "payment-proof").id;
    assert.equal((await call("DELETE", `/claim/${x.id}/document/${proofOf(x.id)}`, { token: admin.token })).status, 200);
    const left = await fetch(`${base}/api/v1/claim/${y.id}/document/${proofOf(y.id)}`, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.equal(left.status, 200);

    const ledger = (await call("GET", "/transaction", { token: fin.token })).body.payLoad as any[];
    assert.equal(ledger.filter((t) => t.claimId === x.id || t.claimId === y.id).length, 2);
    assert.equal((await pay(fin.token, fields())).status, 409); // already paid: can't be paid twice

    const after = (await call("GET", "/payment/due", { token: fin.token })).body.payLoad.facilities.find((f: any) => f.facilityId === "F1");
    assert.equal(after.amount, before.amount - total);
    const history = (await call("GET", "/payment/history?facilityId=F1", { token: fin.token })).body.payLoad;
    assert.deepEqual(history.rows[0].claimIds, [x.id, y.id].sort());
    assert.equal(history.totals.amount, history.rows.reduce((t: number, r: any) => t + r.amount, 0));
  });

  it("records a single claim paid the old way as a payment too, and exports the reports", async () => {
    const fin = await login("j.obi@alihsan.example");
    const claim = await approvedClaim("INV-7-1");
    const done = await call("POST", `/claim/${claim.id}/pay`, { token: fin.token });
    assert.equal(done.status, 200);
    const history = (await call("GET", "/payment/history", { token: fin.token })).body.payLoad.rows as any[];
    assert.ok(history.some((r) => r.claimIds.length === 1 && r.claimIds[0] === claim.id && r.amount === claim.amount));

    const post = (name: string) => fetch(`${base}/api/v1/export/${name}`, { method: "POST", headers: { Authorization: `Bearer ${fin.token}`, "Content-Type": "application/json" }, body: "{}" });
    for (const name of ["payments-due", "payment-claims", "payments-made"]) assert.equal((await post(name)).status, 200, name);
    const detail = (await (await post("payment-claims")).text()).split("\r\n");
    assert.match(detail[0], /Facility total due \(NGN\)$/);
    const made = await (await post("payments-made")).text();
    assert.match(made.split("\r\n")[0], /^Payment,Paid on,Facility/);
    assert.ok(made.includes("TRF-001"));
    const desk = await login("s.bello@alihsan.example");
    const denied = await fetch(`${base}/api/v1/export/payments-due`, { method: "POST", headers: { Authorization: `Bearer ${desk.token}`, "Content-Type": "application/json" }, body: "{}" });
    assert.equal(denied.status, 403);
  });
});

describe("data export and the facility summary", () => {
  const post = (url: string, token: string | null, body?: unknown) =>
    fetch(`${base}/api/v1${url}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body ?? {}),
    });
  const lines = (csv: string) => csv.trim().split("\r\n");

  it("exports each dataset to people who have its page, with only the rows asked for", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    for (const name of ["requests", "claims", "enrollees", "facilities", "users", "activities", "investigations", "deliveries", "reviewers"]) {
      const res = await post(`/export/${name}`, admin.token);
      assert.equal(res.status, 200, name);
      assert.match(res.headers.get("content-type") ?? "", /text\/csv/);
      assert.match(res.headers.get("content-disposition") ?? "", /\.csv"/);
    }
    const all = lines(await (await post("/export/requests", admin.token)).text());
    const two = lines(await (await post("/export/requests", admin.token, { ids: ["CR-1018", "CR-1017", "CR-NOPE"] })).text());
    assert.ok(all.length > 3);
    assert.equal(two.length, 3); // header + the two that exist, in the order asked
    assert.ok(two[1].startsWith("CR-1018") && two[2].startsWith("CR-1017"));

    const users = await (await post("/export/users", admin.token)).text();
    assert.ok(!/password|\$2[aby]\$/i.test(users));
    assert.equal((await post("/export/nonsense", admin.token)).status, 404);
    assert.equal((await post("/export/__proto__", admin.token)).status, 404);
    assert.equal((await post("/export/users", null)).status, 401);
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await post("/export/users", desk.token)).status, 403);
    assert.equal((await post("/export/enrollees", desk.token)).status, 200);
    const many = Array.from({ length: 20000 }, (_, i) => `CR-${i}`);
    assert.equal((await post("/export/enrollees", desk.token, { ids: many })).status, 200);
  });

  it("narrows approved claims, transactions and officer performance, and exports page access", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const get = async (url: string) => (await call("GET", url, { token: admin.token })).body.payLoad as any;
    const paid = await get("/report/approved-claims?status=Paid");
    assert.ok(paid.rows.length > 0 && paid.rows.every((r: any) => r.status === "Paid"));
    const found = await get(`/report/approved-claims?q=${paid.rows[0].id.toLowerCase()}`);
    assert.deepEqual(found.rows.map((r: any) => r.id), [paid.rows[0].id]);
    assert.equal(found.totals.amount, paid.rows[0].amount);

    const tx = await get("/report/transactions?q=hauwa");
    assert.ok(tx.rows.length > 0 && tx.rows.every((r: any) => /hauwa/i.test(r.who)));

    const all = await get("/analytics/reviewers");
    const none = await get("/analytics/reviewers?from=2999-01-01");
    const decided = (list: any[]) => list.reduce((a, p) => a + p.codes.decided + p.claims.decided, 0);
    assert.ok(decided(all) > 0);
    assert.equal(decided(none), 0);
    assert.equal((await call("GET", "/analytics/reviewers?from=2026-02-01&to=2026-01-01", { token: admin.token })).status, 400);
    const csv = await (await post("/export/reviewers", admin.token, { params: { from: "2999-01-01" } })).text();
    assert.ok(lines(csv).length > 1);

    const access = await (await post("/export/access", admin.token)).text();
    assert.match(lines(access)[0], /Customised,dashboard,requests/);
    const hr = await login("f.adamu@alihsan.example");
    assert.equal((await post("/export/access", hr.token)).status, 403);
    assert.ok((await get("/notification/deliveries")).every((d: any) => typeof d.id === "string"));
  });

  it("makes a PDF of any export as well as the CSV", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const isPdf = async (res: Response, name: RegExp) => {
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "application/pdf");
      assert.match(res.headers.get("content-disposition") ?? "", name);
      const bytes = Buffer.from(await res.arrayBuffer());
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
      assert.ok(bytes.length > 1500);
      return bytes;
    };
    for (const name of ["requests", "claims", "enrollees", "facilities", "users", "activities", "investigations", "deliveries", "reviewers", "access", "payments-due", "payment-claims", "payments-made"]) {
      await isPdf(await post(`/export/${name}?format=pdf`, admin.token), /\.pdf"$/);
    }
    // the same rows, narrowed, with the filters noted in the audit trail
    await isPdf(await post("/export/requests?format=pdf", admin.token, { ids: ["CR-1017"], filters: "approved only" }), /requests.*\.pdf"$/);
    const log = (await call("GET", "/audit?action=report.export", { token: admin.token })).body.payLoad.rows as any[];
    assert.ok(log.some((r) => /as PDF/.test(r.summary) && /approved only/.test(r.summary)));

    const get = (url: string) => fetch(`${base}/api/v1${url}`, { headers: { Authorization: `Bearer ${admin.token}` } });
    await isPdf(await get("/report/approved-claims?format=pdf"), /approved-claims-all-time\.pdf"$/);
    await isPdf(await get("/report/transactions?format=pdf&direction=incoming"), /transactions-incoming.*\.pdf"$/);
    await isPdf(await get("/report/facility-summary?format=pdf"), /facility-monthly-summary-.*\.pdf"$/);
    await isPdf(await get("/audit?format=pdf"), /audit-log.*\.pdf"$/);
    assert.match((await (await get("/report/transactions?format=csv")).text()).split("\r\n")[0], /^Reference,Date/); // CSV unchanged

    // access rules are the same as for the CSV
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await post("/export/users?format=pdf", desk.token)).status, 403);
    assert.equal((await post("/export/users?format=pdf", null)).status, 401);
    assert.equal((await post("/export/nonsense?format=pdf", admin.token)).status, 404);
    assert.equal((await fetch(`${base}/api/v1/audit?format=pdf`, { headers: { Authorization: `Bearer ${desk.token}` } })).status, 403);
  });

  it("refuses a PDF with too many rows, and copes with accents, naira and very long text", async () => {
    const { buildTable } = await import("../utils/table-file");
    const many = [["A", "B"], ...Array.from({ length: 5001 }, (_, i) => [`r${i}`, i])];
    await assert.rejects(() => buildTable({ format: "pdf", base: "x", title: "T", lines: many, by: "t" }), /too many for a PDF/);
    const odd = [
      ["Name", "Note", "Amount (NGN)"],
      ["Chukwuemeka \u00d3gb\u00fa \u2013 \u1ee4l\u1ecd", "\u20a65,000 \u2192 \u03b1\u03b2\u03b3 " + "long text ".repeat(120), 1234567],
      [null as any, "", 0],
      [],
      ["Total (NGN)", 1234567],
    ];
    const built = await buildTable({ format: "pdf", base: "odd", title: "Odd characters", subtitle: "filters \u20a6", lines: odd, by: "A. User" });
    assert.equal((built.body as Buffer).subarray(0, 5).toString(), "%PDF-");
    const empty = await buildTable({ format: "pdf", base: "e", title: "Nothing", lines: [["A"]], by: "t" });
    assert.equal((empty.body as Buffer).subarray(0, 5).toString(), "%PDF-");
  });

  it("only ever gives a facility account its own records", async () => {
    const fac = await login("portal@alihsan.example"); // F1
    const mine = (await call("GET", "/claim", { token: fac.token })).body.payLoad as any[];
    const csv = lines(await (await post("/export/claims", fac.token, { ids: ["CL-3006", "CL-3001"] })).text()); // 3006 is another facility's
    assert.deepEqual(csv.slice(1).map((l) => l.split(",")[0]), ["CL-3001"]);
    assert.equal(lines(await (await post("/export/claims", fac.token)).text()).length, mine.length + 1);
    assert.equal((await post("/export/enrollees", fac.token)).status, 403);
  });

  it("summarises codes and claims per facility per month", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("GET", "/report/facility-summary", { token: admin.token });
    assert.equal(res.status, 200);
    const { rows, totals } = res.body.payLoad;
    const requests = (await call("GET", "/request", { token: admin.token })).body.payLoad as any[];
    const claims = (await call("GET", "/claim", { token: admin.token })).body.payLoad as any[];
    assert.equal(totals.codesRequested, requests.length);
    assert.equal(totals.codesReceived, requests.length);
    assert.equal(totals.claimsSubmitted, claims.length);
    assert.equal(totals.claimsAmount, claims.reduce((a, c) => a + c.amount, 0));
    assert.ok(rows.every((r: any) => /^\d{4}-\d{2}$/.test(r.month)));

    const one = await call("GET", "/report/facility-summary?facilityId=F1&from=2026-07-01&to=2026-08-01&tz=0", { token: admin.token });
    assert.ok(one.body.payLoad.rows.length > 0);
    assert.ok(one.body.payLoad.rows.every((r: any) => r.facilityId === "F1" && r.month === "2026-07"));

    const csv = await fetch(`${base}/api/v1/report/facility-summary?format=csv`, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.match(await csv.text(), /Month,Facility,Facility code/);
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("GET", "/report/facility-summary", { token: desk.token })).status, 403);
  });
});

describe("activities", () => {
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const PDF = Buffer.from("%PDF-1.4 activity report");
  const form = (fields: Record<string, string>, files: [string, Buffer | string, string][] = []) => {
    const f = new FormData();
    Object.entries(fields).forEach(([k, v]) => f.set(k, v));
    files.forEach(([field, bytes, name]) => f.append(field, new Blob([bytes as any]), name));
    return f;
  };
  const get = (url: string, token: string) => fetch(`${base}/api/v1${url}`, { headers: { Authorization: `Bearer ${token}` } });
  let id = "";

  it("registers an activity with a report and pictures", async () => {
    const hr = await login("f.adamu@alihsan.example"); // HR staff have the page by default
    const res = await call("POST", "/activity", {
      token: hr.token,
      form: form({ title: "Community outreach", date: "2026-11-20", location: "Zaria", category: "Outreach" }, [
        ["reports", PDF, "Outreach rep\u00f3rt.pdf"],
        ["images", PNG, "one.png"],
        ["images", PNG, "two.png"],
      ]),
    });
    assert.equal(res.status, 201);
    const a = res.body.payLoad;
    id = a.id;
    assert.match(a.id, /^ACT-\d+$/);
    assert.deepEqual(a.files.map((f: any) => f.kind), ["report", "image", "image"]);
    assert.equal(a.files[0].name, "Outreach rep\u00f3rt.pdf");
    assert.equal(a.files[0].storedName, undefined);

    const report = await get(`/activity/${id}/file/${a.files[0].id}`, hr.token);
    assert.equal(report.status, 200);
    assert.match(report.headers.get("content-disposition") ?? "", /attachment/);
    assert.deepEqual(Buffer.from(await report.arrayBuffer()), PDF);
    const image = await get(`/activity/${id}/file/${a.files[1].id}`, hr.token);
    assert.equal(image.headers.get("content-type"), "image/png");
    assert.equal((await fetch(`${base}/api/v1/activity/${id}/file/${a.files[1].id}`)).status, 401);

    const list = await call("GET", "/activity", { token: hr.token });
    assert.equal((list.body.payLoad as any[]).find((x) => x.id === id).title, "Community outreach");
  });

  it("validates the details and refuses files that aren't what they claim", async () => {
    const hr = await login("f.adamu@alihsan.example");
    const bad = [
      form({ title: "", date: "2026-11-20" }),
      form({ title: "x", date: "yesterday" }),
      form({ title: "x", date: "2026-11-20" }, [["reports", "<html>", "report.pdf"]]),
      form({ title: "x", date: "2026-11-20" }, [["images", PDF, "photo.png"]]),
    ];
    for (const f of bad) assert.equal((await call("POST", "/activity", { token: hr.token, form: f })).status, 400);
  });

  it("lets files be added and removed, and only an administrator delete the activity", async () => {
    const hr = await login("f.adamu@alihsan.example");
    const more = await call("POST", `/activity/${id}/files`, { token: hr.token, form: form({}, [["images", PNG, "three.png"]]) });
    assert.equal(more.status, 200);
    assert.equal(more.body.payLoad.files.length, 4);
    const gone = more.body.payLoad.files[1].id;
    const removed = await call("DELETE", `/activity/${id}/file/${gone}`, { token: hr.token });
    assert.equal(removed.body.payLoad.files.length, 3);
    assert.equal((await get(`/activity/${id}/file/${gone}`, hr.token)).status, 404);

    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("GET", "/activity", { token: desk.token })).status, 403);
    assert.equal((await call("DELETE", `/activity/${id}`, { token: hr.token })).status, 403);
    const admin = await login("k.suleiman@alihsan.example");
    assert.equal((await call("DELETE", `/activity/${id}`, { token: admin.token })).status, 200);
    assert.equal((await call("POST", `/activity/${id}/files`, { token: admin.token, form: form({}, [["images", PNG, "x.png"]]) })).status, 404);
  });
});

describe("reconsideration of rejected investigations", () => {
  const items = [{ investigationId: "INV-7-1" }, { investigationId: "INV-7-2" }, { investigationId: "INV-5-3" }];
  const newRequest = async (count = 3) => {
    const desk = await login("s.bello@alihsan.example");
    const med = await login("m.hassan@alihsan.example");
    const made = await call("POST", "/request", { token: desk.token, body: { name: "Appeal Test", kad: "KAD-APPEAL", dx: "Typhoid", planId: "P1", refId: "F3", recvId: "F1", items: items.slice(0, count) } });
    assert.equal(made.status, 201);
    const r = made.body.payLoad;
    await call("POST", `/request/${r.id}/start-review`, { token: med.token });
    return { r, med, desk };
  };
  const reconsider = (token: string, id: string, itemIds: string[], notes = "Persistent fever and a negative malaria test; the clinician needs this done.") =>
    call("POST", `/request/${id}/reconsideration`, { token, body: { itemIds, notes } });
  const decide = (token: string, id: string, decisions: unknown[]) => call("POST", `/request/${id}/reconsideration/decide`, { token, body: { items: decisions } });

  it("lets a facility send a rejected investigation back with notes, keeping the same request and code", async () => {
    const { r, med, desk } = await newRequest();
    const [a, b, c] = r.items;
    const done = await call("POST", `/request/${r.id}/approve`, {
      token: med.token,
      body: { items: [{ id: a.id, approved: true }, { id: b.id, approved: false, reason: "Not indicated" }, { id: c.id, approved: true }] },
    });
    const code = done.body.payLoad.code;
    assert.match(code, /^\d{6}$/);

    const fac = await login("portal@alihsan.example"); // Ummah Mamuda (F1) is the receiving facility
    const north = await login("north@alihsan.example", "Secret123"); // an unrelated facility
    assert.equal((await reconsider(fac.token, r.id, [b.id], "too short")).status, 400); // needs real notes
    assert.equal((await reconsider(desk.token, r.id, [b.id])).status, 403); // facilities only
    assert.equal((await reconsider(med.token, r.id, [b.id])).status, 403);
    assert.equal((await reconsider(north.token, r.id, [b.id])).status, 404); // not theirs
    assert.equal((await reconsider(fac.token, r.id, [a.id])).status, 409); // wasn't rejected
    assert.equal((await reconsider(fac.token, r.id, ["CR-X-IT-9"])).status, 400);

    const sent = await reconsider(fac.token, r.id, [b.id]);
    assert.equal(sent.status, 200);
    const item = sent.body.payLoad.items.find((i: any) => i.id === b.id);
    assert.deepEqual([item.status, item.round, item.final], ["Reconsideration", 1, false]);
    assert.equal(item.notes[0].kind, "Facility notes");
    assert.equal(sent.body.payLoad.code, code); // the code stays
    assert.equal((await reconsider(fac.token, r.id, [b.id])).status, 409); // already waiting

    // not claimable until it is approved
    const claim = (investigationId: string) => call("POST", "/claim", { token: fac.token, body: { name: "Appeal Test", kad: "KAD-APPEAL", linked: code, investigations: [{ investigationId }] } });
    assert.equal((await claim("INV-7-2")).status, 400);

    // it shows up for the medical officer; only they can decide
    const dash = await call("GET", "/analytics/dashboard", { token: (await login("k.suleiman@alihsan.example")).token });
    assert.ok(dash.body.payLoad.review.pendingRequests >= 1);
    assert.equal((await decide(desk.token, r.id, [{ id: b.id, decision: "approve" }])).status, 403);
    assert.equal((await decide(med.token, r.id, [{ id: a.id, decision: "approve" }])).status, 409); // not waiting
    assert.equal((await decide(med.token, r.id, [{ id: "nope", decision: "approve" }])).status, 400);

    await call("POST", `/request/${r.id}/sent`, { token: desk.token });
    const approved = await decide(med.token, r.id, [{ id: b.id, decision: "approve", comment: "Justified by the notes" }]);
    assert.equal(approved.status, 200);
    const out = approved.body.payLoad;
    assert.equal(out.code, code); // same code, no new request
    assert.equal(out.sent, "Not sent"); // the facility has to be told again
    const after = out.items.find((i: any) => i.id === b.id);
    assert.deepEqual([after.status, after.reason, after.round], ["Approved", null, 1]);
    assert.deepEqual(after.notes.map((n: any) => n.kind), ["Facility notes", "Reconsideration decision"]);
    assert.match(after.notes[1].text, /^Approved: Justified/);
    assert.equal((await claim("INV-7-2")).status, 201); // now it can be claimed
  });

  it("can be sent back again and again, until a medical officer marks the rejection final", async () => {
    const { r, med } = await newRequest(2);
    const [a, b] = r.items;
    await call("POST", `/request/${r.id}/approve`, { token: med.token, body: { items: [{ id: a.id, approved: true }, { id: b.id, approved: false }] } });
    const fac = await login("portal@alihsan.example");

    assert.equal((await reconsider(fac.token, r.id, [b.id], "First set of extra notes on the case.")).status, 200);
    const again = await decide(med.token, r.id, [{ id: b.id, decision: "reject", comment: "Still not enough" }]);
    let item = again.body.payLoad.items.find((i: any) => i.id === b.id);
    assert.deepEqual([item.status, item.final, item.reason], ["Rejected", false, "Still not enough"]);

    assert.equal((await reconsider(fac.token, r.id, [b.id], "Second set, with the new lab result attached.")).status, 200); // as often as they like
    const last = await decide(med.token, r.id, [{ id: b.id, decision: "reject", final: true, comment: "Final: not covered" }]);
    item = last.body.payLoad.items.find((i: any) => i.id === b.id);
    assert.deepEqual([item.status, item.final, item.round], ["Rejected", true, 2]);
    assert.equal(item.notes.length, 4);
    const blocked = await reconsider(fac.token, r.id, [b.id], "Third attempt with more notes.");
    assert.equal(blocked.status, 409);
    assert.match(blocked.body.message!, /final/);
  });

  it("reopens a fully rejected request, and issues the code on that same request if something is approved", async () => {
    const { r, med } = await newRequest(2);
    await call("POST", `/request/${r.id}/reject`, { token: med.token, body: { reason: "Not justified" } });
    const rejected = ((await call("GET", "/request", { token: med.token })).body.payLoad as any[]).find((x) => x.id === r.id);
    assert.deepEqual([rejected.status, rejected.code], ["Rejected", null]);

    const fac = await login("portal@alihsan.example");
    const both = r.items.map((i: any) => i.id);
    assert.equal((await reconsider(fac.token, r.id, both, "Examined again today; findings support both tests.")).status, 200);
    const issued = await decide(med.token, r.id, [{ id: both[0], decision: "approve" }, { id: both[1], decision: "reject", comment: "Not needed" }]);
    const out = issued.body.payLoad;
    assert.deepEqual([out.status, out.reviewedBy], ["Approved", "Dr. M. Hassan"]);
    assert.match(out.code, /^\d{6}$/);
    assert.deepEqual(out.items.map((i: any) => i.status), ["Approved", "Rejected"]);
    assert.equal(out.reason, null);
    // the facility can now see and claim against the code, with only the approved investigation
    const codes = (await call("GET", "/request/codes", { token: fac.token })).body.payLoad as any[];
    assert.equal(codes.find((c) => c.id === r.id).items.filter((i: any) => i.status === "Approved").length, 1);

    // everything rejected again: no code, still rejected, the reasons are put together
    const second = await newRequest(1);
    await call("POST", `/request/${second.r.id}/reject`, { token: second.med.token, body: {} });
    await reconsider(fac.token, second.r.id, [second.r.items[0].id], "Some more notes about the findings.");
    const again = await decide(second.med.token, second.r.id, [{ id: second.r.items[0].id, decision: "reject" }]);
    assert.deepEqual([again.body.payLoad.status, again.body.payLoad.code], ["Rejected", null]);
    assert.match(again.body.payLoad.reason, /Not justified, even with the additional clinical notes/);

    const csv = await (await fetch(`${base}/api/v1/export/requests`, { method: "POST", headers: { Authorization: `Bearer ${med.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ ids: [r.id] }) })).text();
    assert.match(csv.split("\r\n")[0], /Rejected,Sent back for reconsideration,Referring facility/);
    assert.ok(csv.includes("sent back 1x"));
  });
});

describe("clinical investigation on a request", () => {
  const body = (extra: Record<string, unknown> = {}) => ({ name: "Clin Test", kad: "KAD-CLIN", dx: "Suspected typhoid", planId: "P1", refId: "F3", recvId: "F1", items: [{ investigationId: "INV-7-1" }], ...extra });

  it("is saved with the request, optional, and carried through lists, codes and exports", async () => {
    const desk = await login("s.bello@alihsan.example");
    const med = await login("m.hassan@alihsan.example");
    const text = "Temp 39.2C for 5 days; malaria test negative; abdominal tenderness.";
    const withIt = await call("POST", "/request", { token: desk.token, body: body({ clinicalInvestigation: `  ${text}  ` }) });
    assert.equal(withIt.status, 201);
    assert.equal(withIt.body.payLoad.clinicalInvestigation, text); // trimmed
    const without = await call("POST", "/request", { token: desk.token, body: body({ clinicalInvestigation: "   " }) });
    assert.equal(without.status, 201);
    assert.equal(without.body.payLoad.clinicalInvestigation, null);
    assert.equal((await call("POST", "/request", { token: desk.token, body: body({ clinicalInvestigation: "x".repeat(2001) }) })).status, 400);

    const list = (await call("GET", "/request", { token: med.token })).body.payLoad as any[];
    assert.equal(list.find((r) => r.id === withIt.body.payLoad.id).clinicalInvestigation, text);
    assert.equal(list.find((r) => r.id === "CR-1017").clinicalInvestigation !== null, true); // the demo requests have one

    const id = withIt.body.payLoad.id;
    await call("POST", `/request/${id}/start-review`, { token: med.token });
    await call("POST", `/request/${id}/approve`, { token: med.token });
    const fac = await login("portal@alihsan.example");
    const mine = ((await call("GET", "/request/codes", { token: fac.token })).body.payLoad as any[]).find((c) => c.id === id);
    assert.equal(mine.clinicalInvestigation, text);
    const decided = ((await call("GET", "/facility/F1/codes", { token: (await login("k.suleiman@alihsan.example")).token })).body.payLoad.received.items as any[]).find((r) => r.id === id);
    assert.equal(decided.clinicalInvestigation, text);

    const csv = await (await fetch(`${base}/api/v1/export/requests`, { method: "POST", headers: { Authorization: `Bearer ${med.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ ids: [id] }) })).text();
    const [header, row] = csv.split("\r\n");
    assert.match(header, /Diagnosis,Clinical investigation,Requested/);
    assert.ok(row.includes(text));
  });
});

describe("NIN on self-enrollment", () => {
  const withNin = (nin?: string) => validEnrollment({ personal: { ...validEnrollment().personal, firstName: "Nin", nin } });

  it("is optional, must be 11 digits when given, and shows to staff who can see enrollees", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const given = await call("POST", "/public/enrollment", { body: withNin("12345678901") });
    assert.equal(given.status, 201);
    const blank = await call("POST", "/public/enrollment", { body: withNin("") });
    assert.equal(blank.status, 201);
    const none = await call("POST", "/public/enrollment", { body: withNin(undefined) });
    assert.equal(none.status, 201);
    for (const bad of ["123", "1234567890A", "123456789012", "1234 5678 901"]) {
      assert.equal((await call("POST", "/public/enrollment", { body: withNin(bad) })).status, 400, bad);
    }

    const list = (await call("GET", "/enrollee", { token: admin.token })).body.payLoad as any[];
    assert.equal(list.find((e) => e.id === given.body.payLoad.enrollmentNumber).nin, "12345678901");
    assert.equal(list.find((e) => e.id === blank.body.payLoad.enrollmentNumber).nin, null);
    assert.ok(!JSON.stringify(given.body).includes("12345678901")); // not echoed back to the public page

    const csv = await (await fetch(`${base}/api/v1/export/enrollees`, { method: "POST", headers: { Authorization: `Bearer ${admin.token}`, "Content-Type": "application/json" }, body: "{}" })).text();
    assert.match(csv, /Marital status,NIN,Phone/);
    assert.ok(csv.includes("12345678901"));
    const audit = await call("GET", "/audit?action=enrollment.create", { token: admin.token });
    assert.ok(!JSON.stringify(audit.body).includes("12345678901")); // never written to the audit log
  });
});

describe("the price list for facilities", () => {
  it("lets a facility read approved prices only, and never change them", async () => {
    const fac = await login("portal@alihsan.example");
    assert.ok(fac.user.screens.includes("price-list"));
    assert.ok(!fac.user.screens.includes("investigation-prices"));
    const list = (await call("GET", "/investigation", { token: fac.token })).body.payLoad as any[];
    assert.ok(list.length > 0 && list.every((i) => i.approved > 0 && i.baseline === null));
    assert.equal((await call("PUT", `/investigation/${list[0].id}`, { token: fac.token, body: { approved: 1 } })).status, 403);

    const admin = await login("k.suleiman@alihsan.example");
    const full = (await call("GET", "/investigation", { token: admin.token })).body.payLoad as any[];
    assert.ok(full.every((i) => typeof i.baseline === "number"));
    assert.ok(!admin.user.screens.includes("price-list"));

    const post = (token: string) => fetch(`${base}/api/v1/export/investigations`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" });
    assert.match((await (await post(fac.token)).text()).split("\r\n")[0], /Service,Approved price \(NGN\)$/);
    assert.match((await (await post(admin.token)).text()).split("\r\n")[0], /Baseline price/);
  });
});

describe("enrollment photos", () => {
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const withPhoto = (bytes: Buffer | string, type = "image/png", name = "me.png") => {
    const form = new FormData();
    form.set("data", JSON.stringify(validEnrollment({ personal: { ...validEnrollment().personal, firstName: "Photo" } })));
    form.set("photo", new Blob([bytes as any], { type }), name);
    return form;
  };

  it("saves the picture with a website enrollment and serves it only to people with the Enrollees page", async () => {
    const res = await call("POST", "/public/enrollment", { form: withPhoto(PNG) });
    assert.equal(res.status, 201);
    const id = res.body.payLoad.enrollmentNumber;

    const admin = await login("k.suleiman@alihsan.example");
    const list = await call("GET", "/enrollee", { token: admin.token });
    const row = (list.body.payLoad as any[]).find((e) => e.id === id);
    assert.equal(row.hasPhoto, true);
    assert.equal(row.photo, undefined); // the stored file name stays on the server

    const url = `${base}/api/v1/enrollee/${id}/photo`;
    const image = await fetch(url, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/png");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);

    assert.equal((await fetch(url)).status, 401);
    const fac = await login("portal@alihsan.example");
    assert.equal((await fetch(url, { headers: { Authorization: `Bearer ${fac.token}` } })).status, 403);
  });

  it("refuses anything that isn't really an image, and a photo that is too large", async () => {
    const disguised = await call("POST", "/public/enrollment", { form: withPhoto("<script>alert(1)</script>") });
    assert.equal(disguised.status, 400);
    const huge = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    assert.equal((await call("POST", "/public/enrollment", { form: withPhoto(huge) })).status, 400);
  });

  it("still enrolls without a picture", async () => {
    const res = await call("POST", "/public/enrollment", { body: validEnrollment() });
    assert.equal(res.status, 201);
    const admin = await login("k.suleiman@alihsan.example");
    const photo = await fetch(`${base}/api/v1/enrollee/${res.body.payLoad.enrollmentNumber}/photo`, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.equal(photo.status, 404);
  });
});

describe("facilities, transactions and the rest of the console", () => {
  it("adds a facility as Pending with generated id and code", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("POST", "/facility", { token: admin.token, body: { name: "New Clinic", tier: "Primary", lga: "Zaria" } });
    assert.equal(res.status, 201);
    assert.equal(res.body.payLoad.status, "Pending");
    assert.match(res.body.payLoad.id, /^F\d+$/);
    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("POST", "/facility", { token: desk.token, body: { name: "x" } })).status, 403);
  });

  it("shows how many codes each facility requested only to people with the Facilities page", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const list = await call("GET", "/facility", { token: admin.token });
    const requests = await call("GET", "/request", { token: admin.token });
    const total = (list.body.payLoad as any[]).reduce((a, f) => a + f.codesRequested, 0);
    assert.equal(total, requests.body.payLoad.length); // every request is counted against its referring facility
    const f1 = (list.body.payLoad as any[]).find((f) => f.id === "F1");
    assert.equal(f1.codesRequested, (requests.body.payLoad as any[]).filter((r) => r.refId === "F1").length);

    const fac = await login("portal@alihsan.example");
    const mine = await call("GET", "/facility", { token: fac.token });
    assert.equal(mine.body.payLoad[0].codesRequested, undefined);
  });

  it("separates incoming self-enrollment payments from outgoing claim payments, and reports on them", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const all = await call("GET", "/report/transactions", { token: admin.token });
    assert.equal(all.status, 200);
    const { rows, totals } = all.body.payLoad;
    const premium = rows.find((r: any) => r.ref.startsWith("PSK-"));
    assert.deepEqual([premium.direction, premium.source], ["Incoming", "Self-enrollment"]);
    const remittance = rows.find((r: any) => r.type === "Facility payment" && r.ref.startsWith("RMT-"));
    assert.deepEqual([remittance.direction, remittance.source], ["Outgoing", "Claim payment"]);
    assert.match(remittance.claimId, /^CL-\d+$/);

    const confirmed = rows.filter((r: any) => r.status === "Confirmed");
    const sum = (d: string) => confirmed.filter((r: any) => r.direction === d).reduce((a: number, r: any) => a + r.amount, 0);
    assert.equal(totals.incoming.amount, sum("Incoming"));
    assert.equal(totals.outgoing.amount, sum("Outgoing"));
    assert.equal(totals.net, sum("Incoming") - sum("Outgoing"));

    const incoming = await call("GET", "/report/transactions?direction=incoming", { token: admin.token });
    assert.ok(incoming.body.payLoad.rows.length > 0 && incoming.body.payLoad.rows.every((r: any) => r.direction === "Incoming"));
    assert.equal(incoming.body.payLoad.totals.outgoing.amount, 0);
    const outgoing = await call("GET", "/report/transactions?direction=outgoing", { token: admin.token });
    assert.ok(outgoing.body.payLoad.rows.every((r: any) => r.direction === "Outgoing"));
    const future = await call("GET", "/report/transactions?from=2999-01-01", { token: admin.token });
    assert.equal(future.body.payLoad.rows.length, 0);
    assert.equal((await call("GET", "/report/transactions?from=2026-02-01&to=2026-01-01", { token: admin.token })).status, 400);

    const csv = await fetch(`${base}/api/v1/report/transactions?format=csv&direction=incoming`, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get("content-disposition") ?? "", /transactions-incoming-all-time\.csv/);
    const text = await csv.text();
    assert.match(text, /Reference,Date,Direction,Source/);
    assert.ok(text.includes("Self-enrollment") && !text.includes("Claim payment"));

    const desk = await login("s.bello@alihsan.example");
    assert.equal((await call("GET", "/report/transactions", { token: desk.token })).status, 403);
  });

  it("records a manual transaction and validates it", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const res = await call("POST", "/transaction", { token: admin.token, body: { who: "Someone", amount: 5000, type: "Premium refund" } });
    assert.equal(res.status, 201);
    assert.match(res.body.payLoad.ref, /^MAN-\d{5}$/);
    assert.equal((await call("POST", "/transaction", { token: admin.token, body: { who: "", amount: -1, type: "Premium" } })).status, 400);
  });

  it("serves plans, templates and the dashboard numbers", async () => {
    const admin = await login("k.suleiman@alihsan.example");
    const plans = await call("GET", "/plan", { token: admin.token });
    assert.equal(plans.body.payLoad.length, 3);
    assert.ok(Array.isArray(plans.body.payLoad[0].items[0]));
    const templates = await call("GET", "/notification/templates", { token: admin.token });
    assert.equal(templates.body.payLoad.length, 5);

    const dash = await call("GET", "/analytics/dashboard", { token: admin.token });
    const d = dash.body.payLoad;
    assert.ok(d.enrollees.total >= 9); // 8 KADCHMA + website enrolments
    assert.ok(d.enrollees.viaWebsite >= 1);
    assert.equal(d.enrollees.expiring.length >= 1, true);
    assert.ok(d.review.queueSize >= 1);
    assert.ok(d.codes.approved >= 4);
    assert.ok(d.enrollees.byPlan.some((p: any) => p.plan === "Family Plan"));
  });

  it("lists the sample diagnoses for signed-in users only", async () => {
    assert.equal((await call("GET", "/diagnosis")).status, 401);
    const desk = await login("s.bello@alihsan.example");
    const res = await call("GET", "/diagnosis", { token: desk.token });
    assert.equal(res.status, 200);
    assert.ok(res.body.payLoad.length >= 20);
    assert.ok(res.body.payLoad.some((d: any) => d.name === "Acute appendicitis" && d.category === "Surgical"));
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const res = await call("GET", "/nope");
    assert.equal(res.status, 404);
    assert.equal(res.body.ok, false);
  });
});
