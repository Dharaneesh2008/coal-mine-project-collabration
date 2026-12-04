import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Lock, Mail, AlertCircle, Cpu, Box, Activity } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@minetwin.local', desc: 'All Access Admin Panel & 3D Twin' },
  { role: 'Mine Administrator', email: 'admin@minetwin.local', desc: 'Workers HR, Fleet & ESP32 Nodes' },
  { role: 'Safety Officer', email: 'safety@minetwin.local', desc: 'Gas Sensors, Sirens & Compliance' },
  { role: 'Mine Supervisor', email: 'supervisor@minetwin.local', desc: 'Shift Roll-Call, RFID Gate & Fans' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('superadmin@minetwin.local');
  const [password, setPassword] = useState('MineTwin@2026');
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
      setError(err.response?.data?.error || 'Unable to authenticate. Ensure backend server is running.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Deep Steel Navy Platform Panel */}
        <div className="lg:col-span-7 bg-[#0F172A] border border-[#1E293B] text-white rounded-2xl p-8 flex flex-col justify-between shadow-xl">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#1E293B] border border-[#334155] text-xs font-medium text-[#E2E8F0] mb-6">
              <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
              <span>Industrial Digital Twin Platform</span>
            </div>

            <div className="flex items-center gap-4 mb-5">
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0891B2] text-white flex items-center justify-center shrink-0 shadow-md">
                <Shield className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-white">SMART MINE</h1>
                <p className="text-xs text-[#94A3B8]">
                  Digital Twin Coal Mine Safety &amp; Environmental Monitoring
                </p>
              </div>
            </div>

            <p className="text-[#CBD5E1] text-sm leading-relaxed">
              Unified control-room monitoring for underground gas telemetry, 3D subterranean cutaway
              visualization, discrete RFID zone checkpoint tracking, and automated ventilation control —
              engineered for live ESP32 hardware &amp; interactive simulation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8">
            <div className="p-3.5 rounded-xl bg-[#1E293B] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                <Activity className="h-3.5 w-3.5 text-[#38BDF8]" />
                <span>Sensor Nodes</span>
              </div>
              <div className="text-xs font-semibold text-white mt-1.5">MQ-4, MQ-7, DHT22, PMS5003</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#1E293B] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                <Box className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>Digital Twin</span>
              </div>
              <div className="text-xs font-semibold text-white mt-1.5">3D Cutaway &amp; Unity WebGL</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#1E293B] border border-[#334155]">
              <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                <Cpu className="h-3.5 w-3.5 text-[#4ADE80]" />
                <span>Hardware Ready</span>
              </div>
              <div className="text-xs font-semibold text-white mt-1.5">ESP32 Ingestion API</div>
            </div>
          </div>
        </div>

        {/* Right Sign-In White Card */}
        <div className="lg:col-span-5 mono-card p-8 flex flex-col justify-center">
          <h2 className="text-xl font-semibold text-[#0F172A]">Operator Sign In</h2>
          <p className="text-xs text-[#64748B] mt-1 mb-6">
            Authenticate with an authorized mine operations account.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1.5">Operator Email</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mono-input w-full pl-9 pr-3 py-2.5 text-sm"
                  placeholder="operator@minetwin.local"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mono-input w-full pl-9 pr-3 py-2.5 text-sm"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mono-btn-primary w-full py-2.5 text-sm disabled:opacity-60"
            >
              {submitting ? 'Authenticating...' : 'Sign In to Control Platform'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
            <div className="text-[11px] font-medium text-[#64748B] mb-2.5">
              Demo Credentials (Password: <code className="text-[#2563EB] font-mono font-semibold">MineTwin@2026</code>)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('MineTwin@2026');
                  }}
                  className="text-left p-2.5 rounded-lg bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#BFDBFE] transition-colors"
                >
                  <div className="text-[11px] font-semibold text-[#0F172A]">{acc.role}</div>
                  <div className="text-[10px] font-medium text-[#2563EB] truncate">{acc.desc}</div>
                  <div className="text-[10px] text-[#64748B] truncate">{acc.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
