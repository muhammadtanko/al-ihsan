import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock, Mail, User, Phone, UserPlus, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";

const SignupPage = () => {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const update =
    (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    setLoading(true);
    try {
      await register({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
      });
      // Self-enrolment kicks off right after account creation.
      navigate("/enroll", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Something went wrong. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-16 px-4">
      <div className="w-full max-w-lg bg-white p-8 shadow-xl rounded-2xl">
        <h1 className="text-3xl font-bold text-[#2E324D] mb-2 text-center">
          Create Your Account
        </h1>
        <p className="text-gray-600 text-center mb-8">
          Register to begin your self-enrolment
        </p>

        {error && (
          <div className="flex items-center gap-2 bg-red-50 text-[#EC3338] border border-red-200 rounded-lg p-3 mb-6 text-sm">
            <AlertCircle size={18} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="First Name" icon={<User size={20} />}>
              <input
                type="text"
                required
                className="bg-transparent w-full outline-none"
                placeholder="First name"
                value={form.firstName}
                onChange={update("firstName")}
              />
            </Field>
            <Field label="Last Name" icon={<User size={20} />}>
              <input
                type="text"
                required
                className="bg-transparent w-full outline-none"
                placeholder="Last name"
                value={form.lastName}
                onChange={update("lastName")}
              />
            </Field>
          </div>

          <Field label="Email" icon={<Mail size={20} />}>
            <input
              type="email"
              required
              className="bg-transparent w-full outline-none"
              placeholder="you@example.com"
              value={form.email}
              onChange={update("email")}
            />
          </Field>

          <Field label="Phone Number" icon={<Phone size={20} />}>
            <input
              type="tel"
              className="bg-transparent w-full outline-none"
              placeholder="+234..."
              value={form.phone}
              onChange={update("phone")}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Password" icon={<Lock size={20} />}>
              <input
                type="password"
                required
                className="bg-transparent w-full outline-none"
                placeholder="••••••••"
                value={form.password}
                onChange={update("password")}
              />
            </Field>
            <Field label="Confirm Password" icon={<Lock size={20} />}>
              <input
                type="password"
                required
                className="bg-transparent w-full outline-none"
                placeholder="••••••••"
                value={form.confirmPassword}
                onChange={update("confirmPassword")}
              />
            </Field>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="bg-[#A8D235] text-[#2E324D] w-full py-3.5 rounded-lg font-bold hover:bg-[#92bb2d] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? "Creating account..." : "Create Account"}{" "}
            <UserPlus size={20} />
          </button>
        </form>

        <p className="text-center text-gray-600 mt-6 text-sm">
          Already have an account?{" "}
          <Link to="/login" className="text-[#A8D235] font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="font-semibold text-[#2E324D] text-sm">{label}</label>
      <div className="flex items-center gap-3 mt-2 bg-gray-100 rounded-lg p-3">
        <span className="text-[#A8D235]">{icon}</span>
        {children}
      </div>
    </div>
  );
}

export default SignupPage;
