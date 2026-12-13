import { useMemo, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useConsoleAuth } from "./auth/ConsoleAuthContext";
import { useConsoleData } from "./data/ConsoleDataContext";
import { NAV_DEFS, NAV_GROUP_DEFS, NAV_ICONS } from "./data/nav";

const COLLAPSE_KEY = "console.sidebar.collapsed";
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

export default function ConsoleLayout() {
  const { user, screens: allowed, logout } = useConsoleAuth();
  const { error: loadError } = useConsoleData();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  // On wide screens the menu can shrink to an icon rail; the choice is remembered on this device.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* private mode: the choice just isn't remembered */
      }
      return !c;
    });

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
        <button className="lg:hidden text-[#2E324D] bg-[#2E324D]/[0.07] hover:bg-[#2E324D]/15 p-1.5" onClick={() => setMobileOpen(true)} aria-label="Open menu">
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
          <div className="text-right hidden sm:block lg:hidden">
            <div className="text-[13px] font-medium text-[#2E324D]">{user?.name}</div>
            <div className="text-[11px] text-gray-500">{user?.title}</div>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-sm text-[#EC3338] font-semibold bg-red-50 hover:bg-red-100 px-2 py-0.5"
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
          className={`fixed lg:static top-0 h-screen lg:h-auto z-40 w-[260px] ${collapsed ? "lg:w-[68px]" : "lg:w-[248px]"} shrink-0 bg-[#2E324D] text-white flex flex-col transition-[transform,width] duration-200 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div className={`flex items-center justify-between h-12 px-4 shrink-0 border-b border-white/10 ${collapsed ? "lg:justify-center lg:px-0" : ""}`}>
            <span className={`text-[10px] tracking-[0.18em] uppercase text-white/50 ${collapsed ? "lg:hidden" : ""}`}>Menu</span>
            <button
              className="hidden lg:inline-flex p-1.5 text-white/60 hover:text-white bg-white/5 hover:bg-white/15"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Expand menu" : "Collapse menu"}
              title={collapsed ? "Expand menu" : "Collapse menu"}
            >
              {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            </button>
            <button className="lg:hidden text-white/70 bg-white/10 hover:bg-white/20 p-1" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-2 px-2.5 space-y-1 [scrollbar-width:thin]">
            {navGroups.map((g, gi) => {
              const open = !closedGroups[g.key];
              // The icon rail has no room for group titles, so groups are separated by a thin rule and always open.
              const showItems = open || collapsed;
              return (
                <div key={g.key} className={collapsed && gi > 0 ? "lg:border-t lg:border-white/10 lg:pt-1" : ""}>
                  <button
                    onClick={() => setClosedGroups((s) => ({ ...s, [g.key]: !s[g.key] }))}
                    aria-expanded={open}
                    className={`group flex items-center gap-2 w-full text-left text-[10.5px] font-semibold tracking-[0.16em] uppercase text-white/45 hover:text-white/80 px-2 pt-3 pb-1.5 ${collapsed ? "lg:hidden" : ""}`}
                  >
                    <span className="flex-1">{g.label}</span>
                    <span className="font-mono text-[10px] text-white/30">{g.items.length}</span>
                    <ChevronDown size={13} className={`transition-transform ${open ? "" : "-rotate-90"}`} />
                  </button>
                  {showItems && (
                    <div className="flex flex-col gap-0.5">
                      {g.items.map(([, id, label]) => {
                        const Icon = NAV_ICONS[id];
                        return (
                          <NavLink
                            key={id}
                            to={`/console/${id}`}
                            title={collapsed ? label : undefined}
                            onClick={() => setMobileOpen(false)}
                            className={({ isActive }) =>
                              `flex items-center gap-3 text-[13.5px] py-2 px-2.5 transition-colors ${collapsed ? "lg:justify-center lg:px-0" : ""} ${
                                isActive
                                  ? "bg-[#A8D235] text-[#2E324D] font-semibold"
                                  : "text-white/75 hover:bg-white/10 hover:text-white"
                              }`
                            }
                          >
                            <Icon size={18} className="shrink-0" aria-hidden />
                            <span className={`truncate ${collapsed ? "lg:hidden" : ""}`}>{label}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className={`shrink-0 border-t border-white/10 p-3 flex items-center gap-2.5 ${collapsed ? "lg:justify-center lg:p-2" : ""}`} title={collapsed ? `${user.name} · ${user.title}` : undefined}>
            <span className="grid place-items-center w-9 h-9 shrink-0 bg-[#A8D235] text-[#2E324D] text-xs font-bold">{initials(user.name)}</span>
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <div className="text-[13px] font-medium truncate">{user.name}</div>
              <div className="text-[11px] text-white/50 truncate">{user.title}</div>
            </div>
          </div>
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
