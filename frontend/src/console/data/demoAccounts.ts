// Seeded demo logins offered on the sign-in page (created by `npm run db:seed`
// in the backend; the password is its SEED_PASSWORD). Shown in development, or
// when the build sets VITE_SHOW_DEMO_ACCOUNTS=true.

export const SHOW_DEMO_ACCOUNTS =
  import.meta.env.DEV || String(import.meta.env.VITE_SHOW_DEMO_ACCOUNTS) === "true";

export const DEMO_PASSWORD = "Console123!";

export const DEMO_ACCOUNTS: { name: string; title: string; email: string }[] = [
  { name: "K. Suleiman", title: "Administrator", email: "k.suleiman@alihsan.example" },
  { name: "Dr. M. Hassan", title: "Medical Officer", email: "m.hassan@alihsan.example" },
  { name: "S. Bello", title: "Desk Officer", email: "s.bello@alihsan.example" },
  { name: "F. Adamu", title: "HR Staff", email: "f.adamu@alihsan.example" },
  { name: "Ummah Mamuda Memorial Hospital", title: "Facility — claims portal", email: "portal@alihsan.example" },
];
