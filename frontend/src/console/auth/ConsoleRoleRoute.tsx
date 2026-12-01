import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useConsoleAuth } from "./ConsoleAuthContext";
import type { ScreenId } from "../types";

// Guards a console screen: unauthenticated users go to the website's /login;
// authenticated users who haven't been granted this page (by role default or
// by the administrator in Access Control) are bounced to the first page they
// do have. Users with no pages at all are handled by ConsoleLayout. The server
// enforces the same rule on every request — this only keeps the UI honest.
export function ConsoleRoleRoute({ screen, children }: { screen: ScreenId; children: ReactNode }) {
  const { user, isAuthenticated, screens } = useConsoleAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!screens.includes(screen)) {
    return <Navigate to={`/console/${screens[0]}`} replace />;
  }

  return <>{children}</>;
}
