import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "api/axios";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ShieldAlert,
  DollarSign,
  CalendarRange,
  Fingerprint,
  ArrowRight,
  ShieldCheck
} from "lucide-react";

// Feature showcase items for the left panel
const FEATURES = [
  {
    icon: DollarSign,
    color: "from-amber-400 to-orange-500",
    glowColor: "rgba(245, 158, 11, 0.15)",
    title: "Automated Payroll Engine",
    description: "Instantly process base salaries, EPF/ETF, allowances, and custom deductions in a single unified flow."
  },
  {
    icon: CalendarRange,
    color: "from-blue-400 to-indigo-500",
    glowColor: "rgba(59, 130, 246, 0.15)",
    title: "Attendance & Leave Sync",
    description: "Track daily clock-ins, calculate overtime, manage leave policies, and reduce manual HR overhead."
  },
  {
    icon: Fingerprint,
    color: "from-emerald-400 to-teal-500",
    glowColor: "rgba(16, 185, 129, 0.15)",
    title: "Biometric & Secure Logs",
    description: "Integrate directly with attendance hardware, logging data with bank-grade security protocols."
  }
];

const Login = () => {
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [remainingAttempts, setRemainingAttempts] = useState(null);
  const [lockUntil, setLockUntil] = useState(null);
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [activeFeature, setActiveFeature] = useState(0);
  const [focusedField, setFocusedField] = useState("");

  // Rotate features showcase
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveFeature((prev) => (prev + 1) % FEATURES.length);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  // Countdown ticker while account is locked
  useEffect(() => {
    if (!lockUntil) return;

    const tick = () => {
      const remainingMs = new Date(lockUntil).getTime() - Date.now();
      if (remainingMs <= 0) {
        setLockSecondsLeft(0);
        setLockUntil(null);
        setError("");
      } else {
        setLockSecondsLeft(Math.ceil(remainingMs / 1000));
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [lockUntil]);

  const formatLockTime = (totalSeconds) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const response = await axios.post("/login", formData);
      const { token, role, permissions } = response.data;
      const normalizedRole = role?.toLowerCase();

      localStorage.setItem("authToken", token);
      localStorage.setItem("userRole", normalizedRole);
      localStorage.setItem("userPermissions", JSON.stringify(permissions));

      if (normalizedRole === "admin" || normalizedRole === "superadmin") {
        window.location.href = "/";
      } else {
        window.location.href = "/employee/management"; // default page
      }
    } catch (err) {
      const data = err.response?.data || {};

      setError(data.message || "Login failed. Please check your credentials.");

      if (err.response?.status === 423 && data.lockUntil) {
        // Account locked — start the countdown
        setLockUntil(data.lockUntil);
        setRemainingAttempts(null);
      } else if (typeof data.remainingAttempts === "number") {
        // Wrong password but not locked yet
        setRemainingAttempts(data.remainingAttempts);
        setLockUntil(null);
      } else {
        // Covers the 409 "already logged in on another device" case too —
        // data.message already has the right text, nothing extra to show.
        setRemainingAttempts(null);
        setLockUntil(null);
      }

      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const CurrentFeatureIcon = FEATURES[activeFeature].icon;

  // Stagger entry animation configurations for form elements
  const containerVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.985 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.55,
        ease: "easeOut",
        when: "beforeChildren",
        staggerChildren: 0.08
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: "easeOut" } }
  };

  return (
    <div className="login-aurora-bg min-h-screen w-full flex items-center justify-center font-sans overflow-y-auto no-scrollbar relative p-4 sm:p-6 lg:p-8">

      {/* Ambient Aurora Mesh & Glass Styles */}
      <style dangerouslySetInnerHTML={{
        __html: `
        .login-aurora-bg {
          background:
            radial-gradient(at 0% 0%, rgba(147, 197, 253, 0.55) 0px, transparent 50%),
            radial-gradient(at 100% 0%, rgba(165, 180, 252, 0.5) 0px, transparent 48%),
            radial-gradient(at 50% 60%, rgba(186, 230, 253, 0.45) 0px, transparent 55%),
            radial-gradient(at 100% 100%, rgba(221, 214, 254, 0.5) 0px, transparent 50%),
            linear-gradient(135deg, #eff6ff 0%, #f5f3ff 50%, #e0f2fe 100%);
        }
        .login-glass-shell {
          background: rgba(255, 255, 255, 0.66);
          backdrop-filter: blur(22px) saturate(180%);
          -webkit-backdrop-filter: blur(22px) saturate(180%);
          border: 1px solid rgba(255, 255, 255, 0.9);
          box-shadow:
            0 24px 64px -12px rgba(30, 58, 138, 0.16),
            0 8px 24px -8px rgba(15, 23, 42, 0.08),
            inset 0 1px 0 rgba(255, 255, 255, 0.95);
        }
        .login-dot-grid {
          background-image: radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px);
          background-size: 20px 20px;
        }
        @keyframes float-slower {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(24px, -28px) scale(1.08); }
        }
        @keyframes float-faster {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(-24px, 24px) scale(1.06); }
        }
        .animate-float-slower { animation: float-slower 14s infinite ease-in-out; }
        .animate-float-faster { animation: float-faster 11s infinite ease-in-out; }

        html, body {
          scrollbar-width: none !important;
          -ms-overflow-style: none !important;
        }
        html::-webkit-scrollbar, body::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
      `}} />

      {/* Outer Ambient Orbs */}
      <div className="pointer-events-none fixed -top-24 -left-24 w-96 h-96 rounded-full bg-blue-400/25 blur-3xl animate-float-slower" />
      <div className="pointer-events-none fixed -bottom-24 -right-24 w-96 h-96 rounded-full bg-indigo-400/25 blur-3xl animate-float-faster" />

      {/* Main Frosted Glass Split Container */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="login-glass-shell w-full max-w-[960px] mx-auto flex flex-col md:flex-row relative z-10 rounded-[26px] overflow-hidden items-stretch min-h-[590px] p-2 sm:p-2.5 gap-2"
      >

        {/* Left Side: Matte Navy Executive Showcase Card */}
        <div className="hidden md:flex md:w-[48%] flex-col justify-between p-8 lg:p-10 relative overflow-hidden rounded-[20px] bg-[#0f172a] text-white border border-slate-800">
          {/* Subtle Grid & Aurora Glows */}
          <div className="login-dot-grid pointer-events-none absolute inset-0 opacity-70" />
          <div className="pointer-events-none absolute -top-24 -left-20 w-72 h-72 rounded-full bg-blue-600/25 blur-3xl animate-float-slower" />
          <div className="pointer-events-none absolute -bottom-24 -right-20 w-72 h-72 rounded-full bg-indigo-500/25 blur-3xl animate-float-faster" />

          {/* Top Brand Lockup */}
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-600/30 p-1.5 border border-blue-400/30">
                <img
                  src="/assets/icon.png"
                  alt="Logo"
                  className="w-full h-full object-contain rounded-md"
                  onError={(e) => {
                    e.target.style.display = "none";
                  }}
                />
              </div>
              <div>
                <span className="text-[16px] font-bold tracking-tight text-white block leading-tight">
                  Softvision IT
                </span>
                <span className="block text-[10px] text-blue-300 font-semibold tracking-widest uppercase mt-0.5">
                  Payroll Suite
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white/[0.08] text-emerald-300 border border-white/10 backdrop-blur-md">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Secure
            </span>
          </div>

          {/* Center Headline + Frosted Feature Showcase */}
          <div className="my-auto py-8 relative z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-400/25 mb-5">
              <ShieldCheck className="w-3.5 h-3.5" /> Enterprise HR &amp; Payroll
            </span>

            <h2 className="text-[32px] lg:text-[36px] font-extrabold text-white leading-[1.15] tracking-tight mb-3">
              Modern Payroll, <br />
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-sky-300 to-indigo-300">
                Effortless Control.
              </span>
            </h2>

            <p className="text-[13px] text-slate-400 leading-relaxed mb-7">
              Manage workforce attendance, biometric sync, statutory deductions, and paysheets from one unified command center.
            </p>

            {/* Glass Feature Card */}
            <div className="rounded-2xl bg-white/[0.06] border border-white/10 backdrop-blur-md p-4 min-h-[126px] flex flex-col justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeFeature}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35, ease: "easeInOut" }}
                  className="space-y-2.5"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl bg-gradient-to-br ${FEATURES[activeFeature].color} flex items-center justify-center shadow-md shrink-0`}
                    >
                      <CurrentFeatureIcon className="w-4.5 h-4.5 text-white" />
                    </div>
                    <h3 className="text-[14px] font-bold text-white">
                      {FEATURES[activeFeature].title}
                    </h3>
                  </div>
                  <p className="text-slate-300/90 leading-relaxed text-[12.5px]">
                    {FEATURES[activeFeature].description}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Slide Indicators */}
            <div className="flex items-center gap-2 mt-4">
              {FEATURES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveFeature(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === activeFeature
                      ? "w-7 bg-blue-500"
                      : "w-2 bg-slate-700 hover:bg-slate-500"
                  }`}
                  aria-label={`Go to slide ${idx + 1}`}
                />
              ))}
            </div>
          </div>

          {/* Footer copyright */}
          <div className="pt-4 border-t border-white/10 flex justify-between items-center text-[11px] text-slate-400 relative z-10">
            <span>&copy; {new Date().getFullYear()} Softvision IT</span>
            <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-slate-300 font-medium">
              v2.1.0
            </span>
          </div>
        </div>

        {/* Right Side: Clean Frosted Glass Login Form */}
        <div className="w-full md:w-[52%] rounded-[20px] bg-white/75 backdrop-blur-xl border border-white/80 p-7 sm:p-10 lg:p-12 flex flex-col justify-between relative overflow-hidden">

          {/* Mobile Brand Header */}
          <div className="flex md:hidden items-center justify-center gap-2.5 mb-6">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-md shadow-blue-600/25 p-1.5">
              <img
                src="/assets/icon.png"
                alt="Logo"
                className="w-full h-full object-contain"
                onError={(e) => {
                  e.target.style.display = "none";
                }}
              />
            </div>
            <div>
              <span className="text-[16px] font-bold text-slate-900 block leading-tight">
                Softvision IT
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-600">
                Payroll Suite
              </span>
            </div>
          </div>

          <div className="my-auto space-y-6 max-w-sm mx-auto w-full">
            <motion.div variants={itemVariants} className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80">
                Admin Portal
              </span>
              <h2 className="text-[26px] font-extrabold text-slate-950 tracking-tight leading-tight">
                Welcome Back
              </h2>
              <p className="text-[13px] text-slate-500">
                Sign in with your account credentials to continue.
              </p>
            </motion.div>

            {/* Error Box */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="bg-rose-50/90 border border-rose-200 text-rose-900 p-3.5 rounded-xl flex items-start gap-2.5 text-xs shadow-sm"
                >
                  <ShieldAlert className="w-4.5 h-4.5 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-rose-700">Authentication Error</p>
                    <p className="mt-0.5 text-rose-700/90 leading-relaxed">{error}</p>

                    {!lockUntil && remainingAttempts !== null && (
                      <p className="mt-1.5 text-rose-600 font-semibold">
                        {remainingAttempts > 0
                          ? `${remainingAttempts} attempt${remainingAttempts === 1 ? "" : "s"} remaining before account lock.`
                          : "This was your last attempt."}
                      </p>
                    )}

                    {lockUntil && lockSecondsLeft > 0 && (
                      <p className="mt-1.5 text-rose-800 font-bold tabular-nums">
                        Try again in {formatLockTime(lockSecondsLeft)}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Form fields */}
            <form onSubmit={handleLogin} className="space-y-4">
              {/* Email Input */}
              <motion.div variants={itemVariants} className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 ml-0.5"
                >
                  Email Address
                </label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Mail
                      className={`w-4 h-4 transition-colors ${
                        focusedField === "email" ? "text-blue-600" : "text-slate-400"
                      }`}
                    />
                  </div>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    onFocus={() => setFocusedField("email")}
                    onBlur={() => setFocusedField("")}
                    placeholder="name@company.com"
                    className="w-full h-11 pl-10 pr-4 bg-white/85 border-[1.5px] border-slate-200/90 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/12 text-[13.5px] font-medium transition-all"
                  />
                </div>
              </motion.div>

              {/* Password Input */}
              <motion.div variants={itemVariants} className="space-y-1.5">
                <div className="flex items-center justify-between ml-0.5">
                  <label
                    htmlFor="password"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                  >
                    Password
                  </label>
                  <a
                    href="#forgot"
                    className="text-[11.5px] font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    Forgot password?
                  </a>
                </div>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Lock
                      className={`w-4 h-4 transition-colors ${
                        focusedField === "password" ? "text-blue-600" : "text-slate-400"
                      }`}
                    />
                  </div>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={formData.password}
                    onChange={handleChange}
                    onFocus={() => setFocusedField("password")}
                    onBlur={() => setFocusedField("")}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-10 pr-11 bg-white/85 border-[1.5px] border-slate-200/90 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-500/12 text-[13.5px] font-medium transition-all"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 transition-colors focus:outline-none cursor-pointer"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </motion.div>

              {/* Remember Device */}
              <motion.div variants={itemVariants} className="flex items-center justify-between pt-0.5">
                <label className="flex items-center gap-2 text-[12.5px] text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500/30 transition cursor-pointer"
                  />
                  <span>Remember this device</span>
                </label>
              </motion.div>

              {/* High-Contrast Black Sign In Button */}
              <motion.div variants={itemVariants} className="pt-1">
                <motion.button
                  type="submit"
                  disabled={isLoading || (lockUntil && lockSecondsLeft > 0)}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  className="w-full h-11 px-4 bg-slate-950 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 text-white font-semibold text-[13.5px] rounded-xl transition-all shadow-lg shadow-slate-900/15 hover:shadow-xl hover:shadow-slate-900/20 focus:outline-none focus:ring-4 focus:ring-blue-500/20 flex items-center justify-center gap-2 group cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing in...</span>
                    </>
                  ) : lockUntil && lockSecondsLeft > 0 ? (
                    <span>Locked — {formatLockTime(lockSecondsLeft)}</span>
                  ) : (
                    <>
                      <span>Sign In to Dashboard</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </>
                  )}
                </motion.button>
              </motion.div>
            </form>
          </div>

          {/* Footer */}
          <div className="text-center text-[11px] text-slate-400 mt-6">
            &copy; {new Date().getFullYear()} Softvision IT. All rights reserved.
          </div>
        </div>

      </motion.div>
    </div>
  );
};

export default Login;
