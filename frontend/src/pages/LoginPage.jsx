import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Router, Shield, Server, Wifi, Database } from "lucide-react";
import toast from "react-hot-toast";
import useAuthStore from "../store/authStore";

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();

  const [form, setForm] = useState({ username: "", password: "" });
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loginStage, setLoginStage] = useState("");

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.username || !form.password) {
      return toast.error("Enter credentials");
    }

    setLoading(true);
    setLoginStage("Checking credentials...");

    try {
      await login(form.username, form.password);

      setLoginStage("Connecting control panel...");
      await delay(500);

      setLoginStage("Preparing router data...");
      await delay(700);

      setLoginStage("Opening dashboard...");
      await delay(500);

      toast.success("Welcome back!");
      navigate("/routers");
    } catch (err) {
      toast.error(err.response?.data?.error || "Login failed");
      setLoading(false);
      setLoginStage("");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_110%)] opacity-50" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-blue-600/10 rounded-full blur-3xl" />

      {loading && <LoginLoadingOverlay stage={loginStage} />}

      <div className={`relative w-full max-w-md transition-all duration-500 ${loading ? "scale-95 opacity-30 blur-sm" : ""}`}>
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-600/10 border border-blue-500/30 mb-4">
            <Router className="w-8 h-8 text-blue-400" />
          </div>
          <h1 className="text-2xl font-bold text-slate-100">MikroPanel</h1>
          <p className="text-slate-500 text-sm mt-1">
            Multi Router Control Center
          </p>
        </div>

        {/* Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <div className="flex items-center gap-2 mb-6">
            <Shield className="w-4 h-4 text-blue-400" />
            <span className="text-sm text-slate-400">Secure Sign In</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="form-label">Username or Email</label>
              <input
                type="text"
                className="input"
                placeholder="admin"
                value={form.username}
                disabled={loading}
                onChange={(e) =>
                  setForm((f) => ({ ...f, username: e.target.value }))
                }
                autoFocus
              />
            </div>

            <div>
              <label className="form-label">Password</label>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  className="input pr-10"
                  placeholder="••••••••"
                  value={form.password}
                  disabled={loading}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, password: e.target.value }))
                  }
                />
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 disabled:opacity-40"
                >
                  {showPwd ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full justify-center py-2.5 mt-2"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function LoginLoadingOverlay({ stage }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md">
      <div className="relative w-full max-w-sm mx-4">
        <div className="absolute -inset-8 bg-blue-600/20 rounded-full blur-3xl login-pulse-glow" />

        <div className="relative bg-slate-900/90 border border-slate-700/80 rounded-3xl p-8 shadow-2xl overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400 to-transparent" />

          <div className="flex justify-center mb-6">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border border-blue-500/20" />
              <div className="absolute inset-2 rounded-full border border-cyan-400/20" />
              <div className="absolute inset-0 rounded-full border-t-blue-400 border-r-transparent border-b-transparent border-l-transparent border-2 login-spin-slow" />
              <div className="absolute inset-3 rounded-full border-t-cyan-300 border-r-transparent border-b-transparent border-l-transparent border-2 login-spin-fast" />

              <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-400/30 flex items-center justify-center shadow-[0_0_30px_rgba(59,130,246,0.25)]">
                <Router className="w-7 h-7 text-blue-300" />
              </div>
            </div>
          </div>

          <h2 className="text-center text-lg font-semibold text-slate-100">
            Loading MikroPanel
          </h2>

          <p className="text-center text-sm text-slate-400 mt-2 min-h-[20px]">
            {stage || "Preparing your workspace..."}
          </p>

          <div className="mt-6 space-y-3">
            <LoadingStep icon={Shield} text="Authenticating user" active />
            <LoadingStep icon={Server} text="Starting backend session" active />
            <LoadingStep icon={Wifi} text="Warming router connections" active />
            <LoadingStep icon={Database} text="Preparing cached data" active />
          </div>

          <div className="mt-6 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-blue-500 login-progress" />
          </div>
        </div>
      </div>
    </div>
  );
}

function LoadingStep({ icon: Icon, text, active }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
        active
          ? "bg-blue-500/10 border-blue-400/30 text-blue-300"
          : "bg-slate-800 border-slate-700 text-slate-500"
      }`}>
        <Icon className="w-4 h-4" />
      </div>

      <span className={active ? "text-slate-300" : "text-slate-500"}>
        {text}
      </span>

      <span className="ml-auto flex gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 login-dot-1" />
        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 login-dot-2" />
        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 login-dot-3" />
      </span>
    </div>
  );
}