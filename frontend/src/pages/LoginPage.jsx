import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Lock, Mail, AlertCircle, Cpu, Box, Activity } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@minetwin.local', desc: 'Complete unrestricted platform control' },
  { role: 'Mine Manager', email: 'admin@minetwin.local', desc: 'Mine ops, zones, workforce & reports' },
  { role: 'Safety Officer', email: 'safety@minetwin.local', desc: 'Hazards, telemetry & compliance' },
  { role: 'Mine Supervisor', email: 'supervisor@minetwin.local', desc: 'Assigned zones ZONE-A & ZONE-B' },
  { role: 'Sensor / IoT Engineer', email: 'iot@minetwin.local', desc: 'Sensors, calibration & ESP32 nodes' },
  { role: 'Worker', email: 'worker@minetwin.local', desc: 'Personal safety portal (WRK-101)' },
  { role: 'Auditor / Viewer', email: 'auditor@minetwin.local', desc: 'Read-only oversight & exports' },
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
    <div className="min-h-screen bg-[#F4F4F5] text-[#09090B] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Black Monochrome Platform Panel */}
        <div className="lg:col-span-6 bg-[#09090B] border border-[#27272A] text-white rounded-2xl p-8 flex flex-col justify-between shadow-xl">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#18181B] border border-[#27272A] text-xs font-medium text-[#E4E4E7] mb-6">
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
              <span>Enterprise RBAC &amp; Digital Twin Platform</span>
            </div>

            <div className="flex items-center gap-4 mb-5">
              <div className="h-12 w-12 rounded-xl bg-white text-[#09090B] flex items-center justify-center shrink-0 shadow-md">
                <Shield className="h-7 w-7" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-white">SMART MINE</h1>
                <p className="text-xs text-[#A1A1AA]">
                  Digital Twin Coal Mine Safety &amp; Environmental Monitoring
                </p>
              </div>
            </div>

            <p className="text-[#D4D4D8] text-sm leading-relaxed">
              Unified control-room monitoring for underground gas telemetry, 3D subterranean cutaway
              visualization, discrete RFID zone checkpoint tracking, and strict 7-role RBAC permission
              governance across live ESP32 hardware &amp; interactive simulation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-8">
            <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A]">
              <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                <Activity className="h-3.5 w-3.5 text-white" />
                <span>Sensor Nodes</span>
              </div>
              <div className="text-xs font-semibold text-white mt-1.5">MQ-4, MQ-7, DHT22, PMS5003</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A]">
              <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                <Box className="h-3.5 w-3.5 text-white" />
                <span>Digital Twin</span>
              </div>
              <div className="text-xs font-semibold text-white mt-1.5">3D Cutaway &amp; Live HUD</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A]">
              <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                <Cpu className="h-3.5 w-3.5 text-white" />
                <span>Hardware Ready</span>
              </div>
              <div className="text-xs font-semibold text-white mt-1.5">ESP32 Ingestion + RBAC</div>
            </div>
          </div>
        </div>

        {/* Right Sign-In White Card */}
        <div className="lg:col-span-6 mono-card p-8 flex flex-col justify-center">
          <h2 className="text-xl font-semibold text-[#09090B]">Operator Sign In</h2>
          <p className="text-xs text-[#52525B] mt-1 mb-6">
            Authenticate with an authorized mine operations account. Server-side permissions apply automatically.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#09090B] mb-1.5">Operator Email</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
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
              <label className="block text-xs font-medium text-[#09090B] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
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

          <div className="mt-6 pt-5 border-t border-[#E4E4E7]">
            <div className="text-[11px] font-medium text-[#52525B] mb-2.5">
              Quick Role Switcher (Password: <code className="text-[#09090B] font-mono font-semibold">MineTwin@2026</code>)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword('MineTwin@2026');
                    }}
                    className={`text-left p-2.5 rounded-lg border transition-colors ${
                      selected
                        ? 'bg-[#09090B] border-[#09090B] text-white'
                        : 'bg-[#FAFAFA] hover:bg-[#F4F4F5] border-[#E4E4E7] text-[#09090B]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{acc.role}</div>
                    <div className={`text-[10px] truncate ${selected ? 'text-[#D4D4D8]' : 'text-[#52525B]'}`}>
                      {acc.desc}
                    </div>
                    <div className={`text-[10px] font-mono truncate ${selected ? 'text-[#A1A1AA]' : 'text-[#71717A]'}`}>
                      {acc.email}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
