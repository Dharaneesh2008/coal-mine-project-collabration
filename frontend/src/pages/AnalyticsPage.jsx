import React, { useEffect, useState } from 'react';
import { BarChart3, Calendar, Fan, Flame, HardHat, Info, Thermometer, Wind } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import api from '../services/api';
import PageHeader from '../components/PageHeader';
import FilterBar from '../components/FilterBar';
import ChartPanel from '../components/ChartPanel';
import LoadingState from '../components/LoadingState';
import MetricCard from '../components/MetricCard';

export default function AnalyticsPage() {
  const [period, setPeriod] = useState('daily');
  const [zoneId, setZoneId] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ period, zoneId });
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);

    api
      .get(`/reports/summary?${params.toString()}`)
      .then(({ data }) => setSummary(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [period, zoneId, fromDate, toDate]);

  const trendMap = {};
  for (const row of summary?.categoryTrends || []) {
    const bucket = row._id?.bucket;
    const cat = row._id?.category;
    if (!bucket || !cat) continue;
    if (!trendMap[bucket]) trendMap[bucket] = { time: bucket.slice(11) };
    trendMap[bucket][cat] = Number((row.avgValue || 0).toFixed(2));
  }
  const trendSeries = Object.values(trendMap).slice(-32);

  const zoneChartData = (summary?.zoneHazards || []).map((z) => ({
    zone: z._id,
    warning: z.warning,
    critical: z.critical,
  }));

  const workerActivityData = (summary?.workerActivity || []).map((w) => ({
    zone: `${w._id?.zoneId} (${w._id?.action})`,
    scans: w.count,
  }));

  const hazardFreqData = (summary?.hazardFrequency || []).map((h) => ({
    name: `${h._id?.category} (${h._id?.severity})`,
    count: h.count,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics"
        subtitle="Multi-zone gas, dust, temperature trends, alert frequency, RFID activity, and ventilation history"
      />

      <div className="px-4 py-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#27272A] flex items-center gap-2">
        <Info className="h-4 w-4 text-[#09090B] shrink-0" />
        <span>
          Charts display persisted MongoDB records (sample size: <strong className="text-[#09090B] font-mono">{summary?.sampleCount ?? 0}</strong> readings).
        </span>
      </div>

      <FilterBar>
        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          <Calendar className="h-4 w-4 text-[#0F172A]" />
          <span>Range:</span>
        </div>
        <select value={period} onChange={(e) => setPeriod(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="daily">Last 24 Hours</option>
          <option value="weekly">Last 7 Days</option>
          <option value="monthly">Last 30 Days</option>
        </select>
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="mono-input px-2.5 py-1.5 text-xs" title="From date" />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="mono-input px-2.5 py-1.5 text-xs" title="To date" />
        <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Zones</option>
          <option value="ZONE-A">ZONE-A</option>
          <option value="ZONE-B">ZONE-B</option>
          <option value="ZONE-C">ZONE-C</option>
          <option value="ZONE-D">ZONE-D</option>
          <option value="ZONE-E">ZONE-E</option>
        </select>
      </FilterBar>

      {loading ? (
        <LoadingState rows={4} label="Aggregating analytics from MongoDB..." />
      ) : (
        <div className="space-y-5">
          {summary?.operationalMetrics && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                title="Sensor Availability"
                value={`${summary.operationalMetrics.sensorAvailabilityPct}%`}
                subtitle={`${summary.operationalMetrics.onlineSensors}/${summary.operationalMetrics.totalSensors} telemetry nodes online`}
                icon={Flame}
                tone="success"
              />
              <MetricCard
                title="Equipment Utilization"
                value={`${summary.operationalMetrics.equipmentUtilizationPct}%`}
                subtitle={`${summary.operationalMetrics.activeEquipment}/${summary.operationalMetrics.totalEquipment} fans & assets active`}
                icon={Fan}
                tone="info"
              />
              <MetricCard
                title="Underground Attendance"
                value={`${summary.operationalMetrics.workerAttendancePct}%`}
                subtitle={`${summary.operationalMetrics.insideWorkers}/${summary.operationalMetrics.totalWorkers} miners checked in`}
                icon={HardHat}
                tone="neutral"
              />
              <MetricCard
                title="Total Zone Incidents"
                value={zoneChartData.reduce((acc, z) => acc + (z.warning || 0) + (z.critical || 0), 0)}
                subtitle={`${summary?.sampleCount ?? 0} sampled telemetry records`}
                icon={BarChart3}
                tone={zoneChartData.some((z) => z.critical > 0) ? 'critical' : 'neutral'}
              />
            </div>
          )}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <ChartPanel title="Gas Level History (CH4 & CO)" subtitle={`Averaged over ${period} buckets`} icon={Flame} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="time" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', fontSize: '12px', color: '#0F172A' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="METHANE" name="Methane (ppm)" stroke="#4F46E5" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="CO" name="CO (ppm)" stroke="#E11D48" strokeWidth={2.2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartPanel>

          <ChartPanel title="Dust Trends (PMS5003)" subtitle={`Respirable dust in µg/m³ (${period})`} icon={Wind} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="time" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', fontSize: '12px', color: '#0F172A' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="DUST" name="Dust (µg/m³)" stroke="#7C3AED" strokeWidth={2.2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartPanel>

          <ChartPanel title="Temperature & Humidity History" subtitle={`DHT22 environmental series (${period})`} icon={Thermometer} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="time" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', fontSize: '12px', color: '#0F172A' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="TEMPERATURE" name="Temp (°C)" stroke="#EA580C" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="HUMIDITY" name="Humidity (%)" stroke="#0891B2" strokeWidth={2.2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartPanel>

          <ChartPanel title="Zone Hazard Comparison" subtitle="Warning vs Critical incidents per zone" icon={BarChart3} heightClass="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="zone" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', fontSize: '12px', color: '#0F172A' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="warning" name="Warnings" fill="#D97706" radius={[6, 6, 0, 0]} />
                <Bar dataKey="critical" name="Critical" fill="#DC2626" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartPanel>

          <ChartPanel title="Worker Checkpoint Activity" subtitle="Discrete RC522 RFID portal scans" icon={HardHat} heightClass="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workerActivityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="zone" stroke="#64748B" fontSize={10} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', fontSize: '12px', color: '#0F172A' }} />
                <Bar dataKey="scans" name="RFID Check-ins / Exits" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartPanel>

          <div className="mono-card p-5 flex flex-col">
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <span className="p-1.5 rounded-md bg-[#ECFEFF] border border-[#A5F3FC] text-[#0891B2]">
                  <Fan className="h-3.5 w-3.5" />
                </span>
                <span>Alert Frequency &amp; Ventilation History</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">Aggregated rule triggers and fan state changes</p>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
              {hazardFreqData.map((h) => (
                <div key={h.name} className="flex justify-between p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="text-[#0F172A]">{h.name}</span>
                  <span className="font-mono font-semibold text-[#2563EB]">{h.count}</span>
                </div>
              ))}
              {(summary?.ventilationHistory || []).slice(0, 6).map((v) => (
                <div key={v.eventId} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex justify-between gap-2">
                  <span className="text-[#0F172A]">
                    {v.zoneId} • {v.action} ({v.value}%)
                  </span>
                  <span className="font-mono text-[#64748B]">{new Date(v.timestamp).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
