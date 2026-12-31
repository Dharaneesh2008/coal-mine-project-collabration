import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ChevronDown, ChevronUp, Eye, EyeOff, Lock, Mail, Shield } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DURATION, EASE, SPRING, tapScale } from '../utils/motion';
import AmbientMotionBackdrop from '../components/AmbientMotionBackdrop';

const TEST_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@minetwin.local' },
  { role: 'Mine Manager', email: 'admin@minetwin.local' },
  { role: 'Safety Officer', email: 'safety@minetwin.local' },
  { role: 'Mine Supervisor', email: 'supervisor@minetwin.local' },
  { role: 'Sensor / IoT Engineer', email: 'iot@minetwin.local' },
  { role: 'Worker (WRK-101)', email: 'worker@minetwin.local' },
  { role: 'Auditor / Viewer', email: 'auditor@minetwin.local' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('superadmin@minetwin.local');
  const [password, setPassword] = useState('MineTwin@2026');
  const [showPassword, setShowPassword] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to authenticate. Check server connection and credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen mac-aurora-bg bg-[#F4F4F5] text-[#09090B] flex flex-col items-center justify-center p-4 sm:p-6">
      <AmbientMotionBackdrop density={44} opacity={0.75} />
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={SPRING.mac}
        className="relative z-10 w-full max-w-[420px] space-y-5"
      >
        {/* Clean Brand Header */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={SPRING.macSnappy}
          className="flex flex-col items-center text-center space-y-2.5"
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            whileHover={{ scale: 1.1, rotate: -4 }}
            className="h-12 w-12 rounded-2xl bg-[#09090B] text-white flex items-center justify-center shadow-lg border border-white/15"
          >
            <Shield className="h-6 w-6" />
          </motion.div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#09090B]">Smart Mine Operations</h1>
            <p className="text-xs text-[#71717A]">Safety Telemetry &amp; 3D Mine Monitoring</p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            {['7-Role RBAC', '3D WebGL Twin', 'Live Socket.IO'].map((tag, i) => (
              <motion.span
                key={tag}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 + i * 0.06, ...SPRING.macSnappy }}
                className="px-2.5 py-0.5 rounded-full bg-white/80 border border-[#E4E4E7] text-[10px] font-mono text-[#52525B] shadow-xs"
              >
                {tag}
              </motion.span>
            ))}
          </div>
        </motion.div>

        {/* Sign-In Frosted Window */}
        <div className="mono-card bg-white/85 mac-glass p-6 sm:p-7 space-y-5 shadow-2xl border-white/60">
          <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]/80">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
            </div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-[#71717A]">
              RBAC Auth Portal
            </span>
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#09090B]">Sign in to your account</h2>
            <p className="text-xs text-[#71717A] mt-0.5">
              Access modules and mine sectors assigned to your role.
            </p>
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: DURATION.fast, ease: EASE.standard }}
                className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#09090B] mb-1.5">Email</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mono-input w-full pl-9 pr-3 py-2 text-sm"
                  placeholder="name@minetwin.local"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#09090B] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mono-input w-full pl-9 pr-10 py-2 text-sm"
                  placeholder="Enter password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#09090B] p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <motion.button
              type="submit"
              whileTap={tapScale}
              disabled={submitting}
              className="mono-btn-primary w-full py-2.5 text-sm disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </motion.button>
          </form>

          {/* Understated Collapsible Evaluation Credentials */}
          <div className="pt-3 border-t border-[#E4E4E7]">
            <button
              type="button"
              onClick={() => setShowAccounts((v) => !v)}
              className="w-full flex items-center justify-between text-xs text-[#52525B] hover:text-[#09090B] py-1 transition-colors"
            >
              <span>Test accounts (Password: <code className="font-mono">MineTwin@2026</code>)</span>
              {showAccounts ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            <AnimatePresence initial={false}>
              {showAccounts && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: DURATION.normal, ease: EASE.standard }}
                  className="overflow-hidden"
                >
                  <div className="mt-2.5 space-y-1">
                    {TEST_ACCOUNTS.map((acc) => {
                      const selected = email === acc.email;
                      return (
                        <motion.button
                          key={acc.email}
                          type="button"
                          whileHover={{ x: 2 }}
                          whileTap={tapScale}
                          onClick={() => {
                            setEmail(acc.email);
                            setPassword('MineTwin@2026');
                          }}
                          className={`relative w-full px-3 py-1.5 rounded-lg text-left text-xs flex items-center justify-between transition-colors ${
                            selected
                              ? 'text-white'
                              : 'bg-[#FAFAFA] hover:bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7]'
                          }`}
                        >
                          {selected && (
                            <motion.span
                              layoutId="loginAccountPill"
                              transition={SPRING.macSnappy}
                              className="absolute inset-0 rounded-lg bg-[#18181B]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10 font-medium">{acc.role}</span>
                          <span className={`relative z-10 font-mono text-[11px] ${selected ? 'text-[#D4D4D8]' : 'text-[#71717A]'}`}>
                            {acc.email}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <p className="text-center text-[11px] text-[#71717A]">
          Smart Coal Mine Safety &amp; Digital Twin Monitoring System
        </p>
      </motion.div>
    </div>
  );
}
