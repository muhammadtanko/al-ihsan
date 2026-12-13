import { useState } from "react";
import { motion } from "framer-motion";
import { Menu, X, LogOut, LayoutDashboard } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export const NavBar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();

  const navLinks = [
    { path: "/", label: "Home" },
    { path: "/about", label: "About Us" },
    { path: "/services", label: "Services" },
    { path: "/facilities", label: "Facilities" },
    { path: "/media", label: "Media" },
    { path: "/contact", label: "Contact" },
  ];

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = () => {
    logout();
    setIsOpen(false);
    navigate("/");
  };

  return (
    <nav className="bg-[#2E324D]/95 backdrop-blur-sm text-white sticky top-0 z-50 shadow-lg">
      <div className="container mx-auto px-4 py-4 flex justify-between items-center">
        {/* Logo Section */}
        <motion.div
          className="flex items-center space-x-2 cursor-pointer"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Link to="/">
            <span className="text-[#A8D235]">Al-Ihsan</span> Health Services
          </Link>
        </motion.div>

        {/* Desktop Menu */}
        <motion.div
          className="hidden md:flex items-center space-x-6"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
        >
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`transition-colors ${
                isActive(link.path) ? "text-[#A8D235]" : "hover:text-[#A8D235]"
              }`}
            >
              {link.label}
            </Link>
          ))}

          <Link
            to="/enrollment"
            className="bg-[#A8D235] text-[#2E324D] px-4 py-2 rounded-lg font-semibold hover:bg-[#92bb2d] transition-all"
          >
            Enroll Now
          </Link>

          {isAuthenticated ? (
            <>
              <Link
                to="/dashboard"
                className="flex items-center gap-1 hover:text-[#A8D235] transition-colors"
              >
                <LayoutDashboard size={18} /> {user?.firstName ?? "Dashboard"}
              </Link>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 text-[#EC3338] bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg font-semibold transition-colors"
              >
                <LogOut size={18} /> Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="hover:text-[#A8D235] transition-colors">
                Login
              </Link>
              {/* <Link
                to="/signup"
                className="bg-[#A8D235] text-[#2E324D] px-4 py-2 rounded-lg font-semibold hover:bg-[#92bb2d] transition-all"
              >
                Sign Up
              </Link> */}
            </>
          )}
        </motion.div>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="md:hidden focus:outline-none bg-gray-100 hover:bg-gray-200 p-1.5 rounded-lg"
        >
          {isOpen ? <X size={28} /> : <Menu size={28} />}
        </button>
      </div>

      {/* Mobile Dropdown Menu */}
      {isOpen && (
        <motion.div
          className="md:hidden bg-[#2E324D] px-4 pb-4 space-y-3"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              onClick={() => setIsOpen(false)}
              className={`block transition-colors ${
                isActive(link.path) ? "text-[#A8D235]" : "hover:text-[#A8D235]"
              }`}
            >
              {link.label}
            </Link>
          ))}

          <div className="border-t border-white/10 pt-3 space-y-3">
            <Link
              to="/enrollment"
              onClick={() => setIsOpen(false)}
              className="inline-block bg-[#A8D235] text-[#2E324D] px-4 py-2 rounded-lg font-semibold"
            >
              Enroll Now
            </Link>
            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-1 hover:text-[#A8D235]"
                >
                  <LayoutDashboard size={18} /> Dashboard
                </Link>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-1 text-[#EC3338] bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg font-semibold"
                >
                  <LogOut size={18} /> Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setIsOpen(false)}
                  className="block hover:text-[#A8D235]"
                >
                  Login
                </Link>
              </>
            )}
          </div>
        </motion.div>
      )}
    </nav>
  );
};
