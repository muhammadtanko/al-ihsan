import { useMemo, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, X } from "lucide-react";
import { useConsoleAuth } from "./auth/ConsoleAuthContext";
import { useConsoleData } from "./data/ConsoleDataContext";
import { NAV_DEFS, NAV_GROUP_DEFS } from "./data/nav";

export default function ConsoleLayout() {
  const { user, screens: allowed, logout } = useConsoleAuth();
  const { error: loadError } = useConsoleData();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});


  const navGroups = useMemo(() => {
    const items = NAV_DEFS.filter(([, id]) => allowed.includes(id));
    return NAV_GROUP_DEFS.map(([key, label, ids]) => ({
      key,
      label,
      items: ids.map((id) => items.find(([, itemId]) => itemId === id)).filter(Boolean) as typeof items,
    })).filter((g) => g.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed.join(",")]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return (
    <div className="console-root h-screen overflow-hidden flex flex-col bg-[#f2f2f3] text-[#1d1f20]">
      <header className="flex items-center gap-4 px-4 py-2 border-b border-[#2E324D]/15 shrink-0 bg-white">
        <button className="lg:hidden text-[#2E324D]" onClick={() => setMobileOpen(true)} aria-label="Open menu">
          <Menu size={22} />
        </button>
        <div>
          <div className="font-semibold text-lg leading-tight text-[#2E324D]">
            <span className="text-[#A8D235] bg-[#2E324D] px-1">AL</span>-IHSAN Health Services
          </div>
          <div className="text-[10px] tracking-[0.14em] uppercase text-gray-500">TPA Operations Console</div>
        </div>
        <span className="hidden sm:inline-flex border border-[#A8D235] text-[#5d7416] text-[11px] px-2 py-0.5">
          Console · v1
        </span>
        <div className="ml-auto flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <div className="text-[13px] font-medium text-[#2E324D]">{user?.name}</div>
            <div className="text-[11px] text-gray-500">{user?.title}</div>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-sm text-[#EC3338] hover:underline"
          >
            <LogOut size={16} /> <span className="hidden sm:inline">Log out</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 ">
        {mobileOpen && (
          <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />
        )}
        <aside
          className={`fixed lg:static top-0 h-screen lg:h-auto z-40 w-[220px] shrink-0 border-r border-[#2E324D]/15 bg-white flex flex-col py-4 overflow-y-auto transition-transform ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
            }`}
        >
          <div className="flex items-center justify-between px-4 mb-2 ">
            <span className="text-[10px] tracking-[0.14em] uppercase text-gray-500">Modules</span>
            <button className="lg:hidden text-gray-400" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>
          <nav className="flex flex-col">
            {navGroups.map((g) => {
              const open = !closedGroups[g.key];
              return (
                <div key={g.key} className="flex flex-col border-t border-[#2E324D]/10">
                  <button
                    onClick={() => setClosedGroups((s) => ({ ...s, [g.key]: !s[g.key] }))}
                    className="flex items-center gap-2 w-full text-left font-heading text-[11px] tracking-[0.14em] uppercase text-gray-500 py-1.5 px-4"
                  >
                    <span className="font-mono text-xs w-2.5 inline-block opacity-70">{open ? "−" : "+"}</span>
                    <span className="flex-1">{g.label}</span>
                    <span className="font-mono text-[10px] opacity-50">{g.items.length}</span>
                  </button>
                  {open && (
                    <div className="flex flex-col pb-2">
                      {g.items.map(([n, id, label]) => (
                        <NavLink
                          key={id}
                          to={`/console/${id}`}
                          onClick={() => setMobileOpen(false)}
                          className={({ isActive }) =>
                            `flex items-center gap-2 text-[13.5px] py-2 pl-3 pr-3.5 border-l-2 ${isActive
                              ? "bg-[#A8D235]/15 border-[#A8D235] text-[#2E324D] font-medium"
                              : "border-transparent text-[#2E324D]/80 hover:bg-black/5"
                            }`
                          }
                        >
                          <span className="font-mono text-[10px] opacity-55 w-[18px] inline-block">{n}</span>
                          <span>{label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-6 py-6" key={location.pathname}>
          <div className="max-w-[1180px] mx-auto">
            {loadError && (
              <div role="alert" className="mb-4 border border-[#EC3338]/30 bg-red-50 text-[#EC3338] text-sm px-3 py-2">
                {loadError}
              </div>
            )}
            {allowed.length === 0 ? (
              <div className="border border-[#2E324D]/15 bg-white p-10 text-center">
                <h1 className="text-xl text-[#2E324D] mb-1">No pages assigned yet</h1>
                <p className="text-sm text-gray-500 max-w-md mx-auto">
                  Your account ({user.title}) hasn&apos;t been given access to any console pages. Ask an
                  administrator to grant access from Access Control.
                </p>
              </div>
            ) : (
              <Outlet />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
