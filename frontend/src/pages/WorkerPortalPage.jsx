import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Award, CheckCircle2, Clock, HardHat, MapPin, Phone, QrCode, Send, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';

export default function WorkerPortalPage() {
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [contactPhone, setContactPhone] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [hazardTitle, setHazardTitle] = useState('');
  const [hazardSeverity, setHazardSeverity] = useState('WARNING');
  const [hazardCategory, setHazardCategory] = useState('SAFETY');
  const [hazardMessage, setHazardMessage] = useState('');
  const [submittingHazard, setSubmittingHazard] = useState(false);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/workers/me');
      setDossier(data);
      setContactPhone(data.profile?.contactPhone || '');
      setEmergencyContact(data.profile?.emergencyContact || '');
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.error || 'Could not load your personal dossier.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDossier();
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
      await loadDossier();
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.error || 'Could not submit hazard report.' });
    } finally {
      setSubmittingHazard(false);
    }
  };

  if (loading && !dossier) {
    return <div className="mono-card p-10 text-center text-sm text-[#71717A]">Loading your personal safety portal...</div>;
  }

  const profile = dossier?.profile || {};
  const zone = dossier?.zone || {};
  const rfidHistory = dossier?.rfidHistory || [];
  const safetyNotifications = dossier?.safetyNotifications || [];
  const assignedTasks = dossier?.assignedTasks || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Personal Safety Portal · ${profile.name || 'Mine Worker'}`}
        subtitle={`Private worker workspace · Badge ${profile.workerId || '—'} · Strictly isolated to your own zone and records`}
        badge={<StatusBadge status={profile.isInsideMine ? 'INSIDE_MINE' : 'OUTSIDE'} />}
      />

      {banner && (
        <div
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
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title={profile.isInsideMine ? 'Current Sector (RFID)' : 'Assigned Work Zone'}
          value={profile.currentZoneId || profile.assignedZoneId || '—'}
          subtitle={`${zone.name || 'Underground Sector'} · HR: ${profile.assignedZoneId || '—'} · ${zone.depthMeters || 0}m`}
          icon={MapPin}
          tone="neutral"
        />
        <MetricCard
          title="Active Zone Alerts"
          value={safetyNotifications.length}
          subtitle={`Sector status: ${zone.status || 'NORMAL'}`}
          icon={AlertTriangle}
          tone={safetyNotifications.length > 0 ? 'warning' : 'success'}
        />
        <MetricCard
          title="Assigned Tasks"
          value={assignedTasks.length}
          subtitle="Active work-zone shift tasks"
          icon={HardHat}
          tone="info"
        />
        <MetricCard
          title="Personal RFID Logs"
          value={rfidHistory.length}
          subtitle={`RFID UID: ${profile.rfidUid || '—'}`}
          icon={QrCode}
          tone="neutral"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="mono-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <Phone className="h-4 w-4 text-[#18181B]" />
              My Profile & Emergency Contact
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
              {profile.currentZoneId || profile.assignedZoneId}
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
              <label className="block text-xs font-medium text-[#52525B] mb-1">Location & Details</label>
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
              Safety Instructions & Training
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
                    <div className="text-[11px] text-[#71717A]">Completed {rec.completedAt}</div>
                  </div>
                  <StatusBadge status={rec.status || 'NORMAL'} label={rec.status || 'VALID'} size="xs" />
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
            Personal Safety Notifications ({profile.assignedZoneId})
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
              <div className="text-xs text-[#71717A]">No tasks queued for {profile.assignedZoneId}.</div>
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
            <Clock className="h-4 w-4 text-[#18181B]" />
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
                      <td className="px-3 py-2 font-medium text-[#09090B]">{ev.checkpoint}</td>
                      <td className="px-3 py-2 font-mono">{ev.zoneId}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={ev.action === 'ENTRY' ? 'INSIDE_MINE' : 'OUTSIDE'} label={ev.action} size="xs" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
