// How audit actions read on screen. The server records `area.verb` (e.g.
// "claim.approve"); anything not listed here falls back to a tidied version.

import type { Tone } from "./utils";

export const AREA_LABEL: Record<string, string> = {
  auth: "Sign-in",
  user: "Users",
  access: "Access control",
  facility: "Facilities",
  investigation: "Price list",
  transaction: "Transactions",
  request: "Pre authorisation code requests",
  claim: "Claims",
  enrollment: "Enrollment",
  report: "Reports",
  document: "Documents",
  activity: "Activities",
  audit: "Audit log",
};

const ACTION_LABEL: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in",
  "auth.login_blocked": "Blocked sign-in",
  "user.register": "User registered",
  "user.disable": "User disabled",
  "user.enable": "User re-enabled",
  "user.status": "User status changed",
  "user.password_change": "Password changed",
  "access.set": "Pages changed",
  "access.reset": "Pages reset",
  "access.reset_all": "All pages reset",
  "facility.add": "Facility added",
  "investigation.update": "Price updated",
  "transaction.record": "Transaction recorded",
  "request.create": "Request created",
  "request.start_review": "Review started",
  "request.approve": "Request approved",
  "request.reject": "Request rejected",
  "request.mark_sent": "Response sent",
  "claim.create": "Claim submitted",
  "claim.start_review": "Review started",
  "claim.approve": "Claim approved",
  "claim.reject": "Claim rejected",
  "claim.edit_line": "Line amount changed",
  "claim.remove_line": "Line cancelled",
  "claim.pay": "Claim paid",
  "claim.proof_add": "Payment proof added",
  "claim.proof_remove": "Payment proof removed",
  "claim.document_download": "Document downloaded",
  "enrollment.create": "Enrolled online",
  "report.export": "Report exported",
  "activity.create": "Activity registered",
  "activity.files_add": "Activity files added",
  "activity.file_remove": "Activity file removed",
  "activity.remove": "Activity deleted",
  "activity.report_download": "Report downloaded",
  "document.upload": "Document uploaded",
  "document.update": "Document changed",
  "document.delete": "Document deleted",
  "document.download": "Document downloaded",
  "audit.export": "Audit log exported",
};

const titleCase = (s: string) => s.replace(/[_.]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const areaOf = (action: string) => action.split(".")[0];
export const areaLabel = (area: string) => AREA_LABEL[area] ?? titleCase(area);
export const actionLabel = (action: string) => ACTION_LABEL[action] ?? titleCase(action);

// Same colours as the statuses: red for refusals and removals, green for things
// that went through, blue for review steps, amber for resets, grey for the rest.
export function actionTone(action: string): Tone {
  if (/(login_failed|login_blocked|reject|disable|remove|cancel)/.test(action)) return "danger";
  if (/reset/.test(action)) return "warning";
  if (/(claim\.pay)/.test(action)) return "teal";
  if (/(approve|register|enable|create|add)/.test(action)) return "success";
  if (/(start_review|mark_sent)/.test(action)) return "info";
  return "neutral";
}
