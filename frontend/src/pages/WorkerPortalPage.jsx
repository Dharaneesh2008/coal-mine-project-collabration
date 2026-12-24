import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { alertSlideIn } from '../utils/motion';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Fan,
  HardHat,
  MapPin,
  Phone,
  QrCode,
  Send,
  ShieldAlert,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import SosHoldButton from '../components/SosHoldButton';

const PPE_CHECKLIST_ITEMS = [
  { id: 'capLamp', label: 'Cap lamp battery charged & tested' },
  { id: 'rescuer', label: 'Self-contained self-rescuer seal intact' },
  { id: 'rfid', label: 'RC522 RFID badge carried on vest' },
  { id: 'gasBrief', label: 'Reviewed CH4 & CO sector thresholds' },
];

function formatElapsedTime(isoTimestamp, isInsideMine, nowMs) {
  if (!isInsideMine || !isoTimestamp) return 'Surface / Off-Shift';
  const start = new Date(isoTimestamp).getTime();
  if (Number.isNaN(start)) return 'Checked In';
  const totalMinutes = Math.max(0, Math.floor((nowMs - start) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${mins}m underground` : `${mins}m underground`;
}

export default function WorkerPortalPage() {
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [contactPhone, setContactPhone] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [hazardTitle, setHazardTitle] = useState('');
  const [hazardSeverity, setHazardSeverity] = useState('WARNING');
  const [hazardCategory, setHazardCategory] = useState('SAFETY');
  const [hazardMessage, setHazardMessage] = useState('');
  const [submittingHazard, setSubmittingHazard] = useState(false);

  const [sosConfirmOpen, setSosConfirmOpen] = useState(false);
  const [sendingSos, setSendingSos] = useState(false);
  const [ppeChecks, setPpeChecks] = useState({
    capLamp: true,
    rescuer: true,
    rfid: true,
    gasBrief: true,
  });

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const loadDossier = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get('/workers/me');
      setDossier(data);
      if (!silent) {
        setContactPhone(data.profile?.contactPhone || '');
        setEmergencyContact(data.profile?.emergencyContact || '');
      }
    } catch (err) {
      if (!silent) {
        setBanner({ type: 'error', text: err.response?.data?.error || 'Could not load your personal dossier.' });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDossier(false);
    const socket = getSocket();
    const handleLiveRefresh = () => loadDossier(true);
    socket.on('rfid:scan', handleLiveRefresh);
    socket.on('worker:update', handleLiveRefresh);
    socket.on('alert:new', handleLiveRefresh);
    socket.on('alert:update', handleLiveRefresh);
    socket.on('zone:update', handleLiveRefresh);
    socket.on('sensor:update', handleLiveRefresh);
    return () => {
      socket.off('rfid:scan', handleLiveRefresh);
      socket.off('worker:update', handleLiveRefresh);
      socket.off('alert:new', handleLiveRefresh);
      socket.off('alert:update', handleLiveRefresh);
      socket.off('zone:update', handleLiveRefresh);
      socket.off('sensor:update', handleLiveRefresh);
    };
  }, [loadDossier]);

  const handleSaveContact = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setBanner(null);
    try {
      const { data } = await api.put('/workers/me', { contactPhone, emergencyContact });
      setDossier((prev) => ({ ...prev, profile: data.profile }));
      setBanner({ type: 'success', text: 'Your personal contact details were updated cleanly.' });
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.error || 'Failed to update profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleReportHazard = async (e) => {
    e.preventDefault();
    if (!hazardTitle.trim()) return;
    setSubmittingHazard(true);
    setBanner(null);
    try {
      const activeZone = dossier?.profile?.currentZoneId || dossier?.profile?.assignedZoneId;
      await api.post('/alerts/report', {
        title: hazardTitle.trim(),
        severity: hazardSeverity,
        category: hazardCategory,
        zoneId: activeZone,
        message: hazardMessage.trim() || hazardTitle.trim(),
      });
      setHazardTitle('');
      setHazardMessage('');
      setBanner({
        type: 'success',
        text: `Hazard report submitted for ${activeZone}. Safety Officer & Supervisor notified.`,
      });
      await loadDossier(true);
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.error || 'Could not submit hazard report.' });
    } finally {
      setSubmittingHazard(false);
    }
  };

  const handleConfirmSos = async () => {
    setSendingSos(true);
    setBanner(null);
    try {
      const activeZone = dossier?.profile?.currentZoneId || dossier?.profile?.assignedZoneId || 'ZONE-A';
      const checkpoint = dossier?.profile?.lastCheckpoint || 'Underground Drift';
      await api.post('/alerts/report', {
        title: `WORKER SOS: ${dossier?.profile?.workerId || 'Miner'} in ${activeZone}`,
        severity: 'CRITICAL',
        category: 'SAFETY',
        zoneId: activeZone,
        message: `Emergency SOS triggered by ${dossier?.profile?.name || 'Miner'} (${dossier?.profile?.workerId || ''}) near ${checkpoint}. Immediate rescue/supervisor check requested.`,
      });
      setBanner({
        type: 'error',
        text: `CRITICAL SOS alert dispatched for ${activeZone}. Safety Control & Sector Supervisor alerted.`,
      });
      await loadDossier(true);
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.error || 'Failed to dispatch SOS alert.' });
    } finally {
      setSendingSos(false);
      setSosConfirmOpen(false);
    }
  };

  if (loading && !dossier) {
    return <div className="mono-card p-10 text-center text-sm text-[#71717A]">Loading your personal safety portal...</div>;
  }

  const profile = dossier?.profile || {};
  const zone = dossier?.zone || {};
  const activeZoneId = profile.currentZoneId || profile.assignedZoneId;
  const rfidHistory = dossier?.rfidHistory || [];
  const safetyNotifications = dossier?.safetyNotifications || [];
  const assignedTasks = dossier?.assignedTasks || [];
  const zoneSensors = dossier?.zoneSensors || [];
  const sectorHeadcount = dossier?.sectorHeadcount ?? 0;
  const evacuationRoute = dossier?.evacuationRoute || {};
  const checkedPpeCount = Object.values(ppeChecks).filter(Boolean).length;
  const shiftElapsed = formatElapsedTime(profile.lastScanTime, profile.isInsideMine, nowMs);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Personal Safety Portal · ${profile.name || 'Mine Worker'}`}
        subtitle={`Private worker workspace · Badge ${profile.workerId || '—'} · Strictly isolated to your own sector & safety records`}
        badge={<StatusBadge status={profile.status || (profile.isInsideMine ? 'INSIDE_MINE' : 'OUTSIDE')} />}
        actions={
          <SosHoldButton
            disabled={sendingSos}
            sending={sendingSos}
            label="Hold for SOS"
            onHoldComplete={handleConfirmSos}
            onQuickClick={() => setSosConfirmOpen(true)}
          />
        }
      />

      {(zone.status === 'CRITICAL' || zone.status === 'WARNING' || zone.buzzerActive) && (
        <motion.div
          variants={alertSlideIn}
          initial="initial"
          animate="animate"
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex flex-wrap items-center justify-between gap-3 ${
            zone.status === 'CRITICAL' || zone.buzzerActive
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert className={`h-4 w-4 shrink-0 ${zone.status === 'CRITICAL' || zone.buzzerActive ? 'sm-pulse-safe' : ''}`} />
            <span>
              <strong>Sector {activeZoneId} {zone.status || 'HAZARD'} Alert:</strong>{' '}
              {zone.buzzerActive
                ? `Evacuation alarm active — follow escape route (${evacuationRoute.primaryExit || 'Main Portal'}).`
                : `Elevated atmospheric readings detected in ${zone.name || activeZoneId}. Follow supervisor safety instructions.`}
            </span>
          </div>
          <span className="font-mono shrink-0 flex items-center gap-1">
            <Fan className={`h-3.5 w-3.5 ${zone.fanSpeedPercent > 0 ? 'animate-spin' : ''}`} style={zone.fanSpeedPercent > 0 ? { animationDuration: '1.8s' } : undefined} /> {zone.fanSpeedPercent ?? 0}%
          </span>
        </motion.div>
      )}

      {banner && (
        <motion.div
          variants={alertSlideIn}
          initial="initial"
          animate="animate"
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between ${
            banner.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} className="underline ml-4">
            Dismiss
          </button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title={profile.isInsideMine ? 'Current Sector (RFID)' : 'Assigned Work Zone'}
          value={activeZoneId || '—'}
          subtitle={`${zone.name || 'Underground Sector'} · ${sectorHeadcount} crew inside sector`}
          icon={MapPin}
          tone="neutral"
        />
        <MetricCard
          title="Shift Exposure Timer"
          value={profile.isInsideMine ? shiftElapsed.replace(' underground', '') : 'OFF-SHIFT'}
          subtitle={`HR Zone: ${profile.assignedZoneId || '—'} · Depth: ${zone.depthMeters || 0}m`}
          icon={Clock}
          tone="info"
        />
        <MetricCard
          title="Active Sector Alerts"
          value={safetyNotifications.length}
          subtitle={`Sector status: ${zone.status || 'NORMAL'} · Fan ${zone.fanSpeedPercent ?? 0}%`}
          icon={AlertTriangle}
          tone={safetyNotifications.length > 0 ? 'warning' : 'success'}
        />
        <MetricCard
          title="Assigned Shift Tasks"
          value={assignedTasks.length}
          subtitle={`RFID: ${profile.rfidUid || '—'} · PPE ${checkedPpeCount}/${PPE_CHECKLIST_ITEMS.length}`}
          icon={HardHat}
          tone="info"
        />
      </div>

      {/* Live Sector Atmospheric Readings + Escape Route Guidance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#09090B]" />
              Live Air &amp; Gas Safety in Your Sector ({activeZoneId || '—'})
            </h2>
            <StatusBadge status={zone.status || 'NORMAL'} size="xs" />
          </div>

          {zoneSensors.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#71717A]">
              No environmental sensors currently mapped to {activeZoneId}.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {zoneSensors.map((s) => (
                <div key={s.sensorId} className="p-3.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold text-[#09090B]">{s.category}</span>
                    <StatusBadge status={s.status} size="xs" />
                  </div>
                  <div className="text-lg font-mono font-semibold text-[#09090B]">
                    {s.latestValue} <span className="text-xs font-normal text-[#71717A]">{s.unit}</span>
                  </div>
                  <div className="text-[11px] text-[#71717A] truncate">
                    Warn: {s.thresholds?.warning ?? '—'} · Crit: {s.thresholds?.critical ?? '—'} {s.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#09090B]" />
              Nearest Escape &amp; Refuge Route
            </h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7]">
              <div className="text-[11px] text-[#71717A] uppercase font-semibold">Primary Egress Path</div>
              <div className="font-medium text-[#09090B] mt-0.5">{evacuationRoute.primaryExit || 'Main Portal Drift'}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7]">
              <div className="text-[11px] text-[#71717A] uppercase font-semibold">Emergency Muster / Refuge Bay</div>
              <div className="font-medium text-[#09090B] mt-0.5">{evacuationRoute.musterPoint || 'Surface Assembly Pad'}</div>
            </div>
            <div className="flex items-center justify-between px-1 text-[#52525B]">
              <span>Estimated Walk Time</span>
              <span className="font-mono font-semibold text-[#09090B]">~{evacuationRoute.travelTimeMin || 4} min</span>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E4E4E7] space-y-2">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#71717A]">
              Pre-Entry PPE Check ({checkedPpeCount}/{PPE_CHECKLIST_ITEMS.length})
            </div>
            {PPE_CHECKLIST_ITEMS.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-xs text-[#27272A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(ppeChecks[item.id])}
                  onChange={(e) => setPpeChecks((prev) => ({ ...prev, [item.id]: e.target.checked }))}
                  className="rounded border-[#D4D4D8]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="mono-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <Phone className="h-4 w-4 text-[#18181B]" />
              My Profile &amp; Emergency Contact
            </h2>
            <span className="text-[11px] font-mono bg-[#F4F4F5] px-2 py-0.5 rounded border border-[#E4E4E7]">
              {profile.shift || 'DAY'} SHIFT
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[#71717A] block">Worker ID</span>
              <span className="font-mono font-semibold text-[#09090B]">{profile.workerId}</span>
            </div>
            <div>
              <span className="text-[#71717A] block">Designation</span>
              <span className="font-medium text-[#09090B]">{profile.designation}</span>
            </div>
            <div>
              <span className="text-[#71717A] block">RFID Tag UID</span>
              <span className="font-mono text-[#09090B]">{profile.rfidUid}</span>
            </div>
            <div>
              <span className="text-[#71717A] block">Last Checkpoint</span>
              <span className="text-[#09090B]">{profile.lastCheckpoint || '—'}</span>
            </div>
          </div>

          <form onSubmit={handleSaveContact} className="space-y-3 pt-3 border-t border-[#E4E4E7]">
            <div>
              <label className="block text-xs font-medium text-[#52525B] mb-1">Personal Phone Number</label>
              <input
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mono-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52525B] mb-1">Emergency Contact</label>
              <input
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Family / Next of Kin"
                className="mono-input w-full px-3 py-2 text-xs"
              />
            </div>
            <button type="submit" disabled={savingProfile} className="mono-btn-primary w-full py-2 text-xs">
              {savingProfile ? 'Saving Contact...' : 'Update Permitted Contact Info'}
            </button>
          </form>
        </div>

        <div className="mono-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#B91C1C]" />
              Report Hazard / Emergency
            </h2>
            <span className="text-[11px] font-mono bg-[#18181B] text-white px-2 py-0.5 rounded">
              {activeZoneId}
            </span>
          </div>

          <form onSubmit={handleReportHazard} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#52525B] mb-1">Hazard Title</label>
              <input
                required
                value={hazardTitle}
                onChange={(e) => setHazardTitle(e.target.value)}
                placeholder="e.g. Roof crack or dust visibility drop"
                className="mono-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Severity</label>
                <select
                  value={hazardSeverity}
                  onChange={(e) => setHazardSeverity(e.target.value)}
                  className="mono-input w-full px-3 py-2 text-xs"
                >
                  <option value="WARNING">WARNING</option>
                  <option value="CRITICAL">CRITICAL EMERGENCY</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Category</label>
                <select
                  value={hazardCategory}
                  onChange={(e) => setHazardCategory(e.target.value)}
                  className="mono-input w-full px-3 py-2 text-xs"
                >
                  <option value="SAFETY">SAFETY</option>
                  <option value="GAS">GAS SMELL / LEAK</option>
                  <option value="VENTILATION">VENTILATION</option>
                  <option value="EQUIPMENT">EQUIPMENT</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52525B] mb-1">Location &amp; Details</label>
              <textarea
                rows={3}
                value={hazardMessage}
                onChange={(e) => setHazardMessage(e.target.value)}
                placeholder="Describe exact drift marker and condition..."
                className="mono-input w-full px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={submittingHazard}
              className="mono-btn-primary w-full py-2 text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Send className="h-3.5 w-3.5" />
              {submittingHazard ? 'Submitting...' : 'Submit Hazard Report'}
            </button>
          </form>
        </div>

        <div className="mono-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#18181B]" />
              Safety Instructions &amp; Training
            </h2>
          </div>

          <div>
            <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#71717A] mb-2">
              Standard Operating Safety Rules
            </h3>
            <ul className="space-y-1.5 text-xs text-[#27272A]">
              {(profile.safetyInstructions || []).map((inst, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] shrink-0 mt-0.5" />
                  <span>{inst}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 border-t border-[#E4E4E7]">
            <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#71717A] mb-2 flex items-center gap-1">
              <Award className="h-3.5 w-3.5" />
              Personal Certifications
            </h3>
            <div className="space-y-2">
              {(profile.trainingRecords || []).map((rec, i) => (
                <div key={i} className="p-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-[#09090B]">{rec.title}</div>
                    <div className="text-[11px] text-[#71717A]">
                      Completed {rec.completedDate || '—'} · Expires {rec.expiresDate || '—'}
                    </div>
                  </div>
                  <StatusBadge status={rec.status || 'VALID'} label={rec.status || 'VALID'} size="xs" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="mono-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2 border-b border-[#E4E4E7] pb-3">
            <AlertTriangle className="h-4 w-4 text-[#D97706]" />
            Personal Safety Notifications ({activeZoneId || '—'})
          </h2>
          {safetyNotifications.length === 0 ? (
            <div className="text-xs text-[#71717A] py-6 text-center">No active hazards reported in your sector.</div>
          ) : (
            <div className="space-y-2.5">
              {safetyNotifications.map((n) => (
                <div key={n.alertId} className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#09090B]">{n.title}</span>
                    <StatusBadge status={n.severity} size="xs" />
                  </div>
                  <p className="text-[#52525B]">{n.message}</p>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#E4E4E7]">
            <h3 className="text-xs font-semibold text-[#09090B] mb-2">Assigned Work-Zone Tasks</h3>
            {assignedTasks.length === 0 ? (
              <div className="text-xs text-[#71717A]">No tasks queued for {activeZoneId}.</div>
            ) : (
              <div className="space-y-2">
                {assignedTasks.map((t) => (
                  <div key={t.taskId} className="p-2.5 rounded-lg border border-[#E4E4E7] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-[#09090B]">{t.title}</div>
                      <div className="text-[11px] text-[#71717A]">
                        Priority: {t.priority} · Due: {t.dueShift || 'Current Shift'}
                      </div>
                    </div>
                    <StatusBadge status={t.status === 'COMPLETED' ? 'RESOLVED' : 'WARNING'} label={t.status} size="xs" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mono-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2 border-b border-[#E4E4E7] pb-3">
            <QrCode className="h-4 w-4 text-[#18181B]" />
            Personal RFID Checkpoint History
          </h2>
          {rfidHistory.length === 0 ? (
            <div className="text-xs text-[#71717A] py-6 text-center">No personal RFID gate scans recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#FAFAFA] text-[#52525B] border-b border-[#E4E4E7]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Time</th>
                    <th className="px-3 py-2 font-semibold">Checkpoint</th>
                    <th className="px-3 py-2 font-semibold">Zone</th>
                    <th className="px-3 py-2 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {rfidHistory.map((ev) => (
                    <tr key={ev._id || ev.eventId}>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#52525B]">
                        {new Date(ev.timestamp || ev.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 font-medium text-[#09090B]">{ev.checkpointName || ev.checkpoint || 'Portal Gate'}</td>
                      <td className="px-3 py-2 font-mono">{ev.zoneId}</td>
                      <td className="px-3 py-2">
                        <StatusBadge
                          status={ev.action === 'ENTRY' ? 'INSIDE_MINE' : ev.action === 'CHECKPOINT' ? 'CHECKPOINT' : 'OUTSIDE'}
                          label={ev.action}
                          size="xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={sosConfirmOpen}
        title="Dispatch Sector Emergency SOS"
        message={`Confirm CRITICAL emergency SOS alert for ${activeZoneId} (${profile.lastCheckpoint || 'Current Drift'})? Safety Control and your Sector Supervisor will be notified immediately.`}
        confirmLabel={sendingSos ? 'Sending SOS...' : 'Confirm & Send SOS'}
        onConfirm={handleConfirmSos}
        onCancel={() => setSosConfirmOpen(false)}
      />
    </div>
  );
}
