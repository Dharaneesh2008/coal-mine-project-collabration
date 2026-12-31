import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Cpu, Lock, Radio, Wifi, WifiOff, Wrench } from 'lucide-react';
import { useMine } from '../contexts/MineContext';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import { MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';

export default function IotEngineerDashboardPage() {
  const navigate = useNavigate();
  const { sensors, alerts, initialLoading } = useMine();

  const onlineSensors = sensors.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI');
  const offlineSensors = sensors.filter((s) => s.connectionStatus !== 'ONLINE' || s.deviceId === 'AWAITING-WOKWI');
  const techAlerts = alerts.filter((a) => a.category === 'HARDWARE' || a.category === 'COMMUNICATION' || a.status === 'ACTIVE').slice(0, 6);

  const devices = useMemo(() => {
    const map = {};
    for (const s of sensors) {
      const key = s.deviceId || 'UNASSIGNED';
      if (!map[key]) {
        map[key] = {
          deviceId: key,
          model: s.hardwareModel || 'ESP32 Node',
          zoneId: s.zoneId,
          sensorCount: 0,
          online: 0,
          lastHeartbeat: s.lastUpdated,
        };
      }
      map[key].sensorCount += 1;
      if (s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI') map[key].online += 1;
    }
    return Object.values(map);
  }, [sensors]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sensor & IoT Telemetry Workbench"
        subtitle="Technical device registration, calibration parameters, ESP32 ingestion status & connectivity diagnostics"
        actions={
          <div className="flex items-center gap-2">
            <button onClick={() => navigate('/sensors')} className="mono-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5" />
              Manage & Calibrate Sensors
            </button>
            <button onClick={() => navigate('/hardware')} className="mono-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" />
              ESP32 Integrations
            </button>
          </div>
        }
      />

      <div className="mono-card p-4 bg-[#FAFAFA] border-l-4 border-l-[#09090B] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Lock className="h-4 w-4 text-[#09090B] shrink-0" />
          <div className="text-xs text-[#27272A]">
            <strong className="text-[#09090B]">Technical Safeguard Active:</strong> You have full read/write permissions for sensor registration, calibration & ESP32 telemetry. Equipment fan/buzzer actuation and user permission edits are restricted.
          </div>
        </div>
      </div>

      {initialLoading && sensors.length === 0 ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <TableSkeleton rows={5} cols={4} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Registered Sensors" value={sensors.length} subtitle="Configured across mine sectors" icon={Radio} tone="neutral" onClick={() => navigate('/sensors')} />
        <MetricCard title="Online Channels" value={onlineSensors.length} subtitle="Actively streaming telemetry" icon={Wifi} tone="success" />
        <MetricCard
          title="Offline / Awaiting Hardware"
          value={offlineSensors.length}
          subtitle="Requires ESP32 check or calibration"
          icon={WifiOff}
          tone={offlineSensors.length > 0 ? 'warning' : 'success'}
        />
        <MetricCard title="ESP32 Gateways" value={devices.length} subtitle="Logical ingestion endpoints" icon={Cpu} tone="info" onClick={() => navigate('/hardware')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="mono-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <Cpu className="h-4 w-4" />
              ESP32 Device Ingestion Endpoints
            </h2>
            <button onClick={() => navigate('/hardware')} className="text-xs font-medium text-[#18181B] underline">
              Hardware Bridge
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAFAFA] text-[#52525B] border-b border-[#E4E4E7]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Device ID</th>
                  <th className="px-3 py-2 font-semibold">Zone</th>
                  <th className="px-3 py-2 font-semibold">Channels</th>
                  <th className="px-3 py-2 font-semibold">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {devices.map((d) => (
                  <tr key={d.deviceId}>
                    <td className="px-3 py-2 font-mono font-semibold text-[#09090B]">{d.deviceId}</td>
                    <td className="px-3 py-2 font-mono">{d.zoneId}</td>
                    <td className="px-3 py-2 font-mono">{d.online}/{d.sensorCount}</td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        status={d.online > 0 && d.deviceId !== 'AWAITING-WOKWI' ? 'ONLINE' : 'OFFLINE'}
                        size="xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mono-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <Activity className="h-4 w-4" />
              Sensor Calibration & Diagnostics
            </h2>
            <button onClick={() => navigate('/sensors')} className="text-xs font-medium text-[#18181B] underline">
              Open Calibration Matrix
            </button>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {sensors.slice(0, 8).map((s) => (
              <div key={s.sensorId} className="p-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-[#09090B]">
                    <span className="font-mono font-semibold mr-1.5">{s.sensorId}</span>
                    {s.name}
                  </div>
                  <div className="text-[11px] text-[#71717A]">
                    {s.zoneId} · {s.hardwareModel} · Slope {s.calibration?.slope ?? 1} · Reading{' '}
                    <strong className="text-[#09090B] font-mono">
                      {s.lastValue} {s.unit}
                    </strong>
                  </div>
                </div>
                <StatusBadge status={s.deviceId === 'AWAITING-WOKWI' ? 'OFFLINE' : s.connectionStatus} size="xs" />
              </div>
            ))}
          </div>
          {techAlerts.length > 0 && (
            <div className="pt-2 border-t border-[#E4E4E7]">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                Recent Alerts ({techAlerts.length})
              </span>
            </div>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
