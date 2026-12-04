/**
 * Centralized Color-Theory Theme Configuration
 * Implements a 60-30-10 Industrial Palette:
 *   60% Cool Slate Daylight Surfaces (#F1F5F9 / #FFFFFF)
 *   30% Deep Steel Navy Chrome (#0F172A / #1E293B)
 *   10% Industrial Cobalt (#2563EB) + Telemetry Cyan (#0891B2) + Semantic Safety
 */
export const THEME = {
  colors: {
    mainBackground: '#F1F5F9',
    sidebarBackground: '#0F172A',
    cardBackground: '#FFFFFF',
    primaryText: '#0F172A',
    secondaryText: '#475569',
    mutedText: '#64748B',
    border: '#E2E8F0',
    primaryButton: '#2563EB',
    primaryHover: '#1D4ED8',
    buttonText: '#FFFFFF',
    hoverBackground: '#EFF6FF',
    inputBackground: '#F8FAFC',
    darkPanel: '#0F172A',
    darkPanelElevated: '#1E293B',
    darkPanelText: '#F8FAFC',
    cyanAccent: '#0891B2',
    semantic: {
      normal: '#16A34A',
      warning: '#D97706',
      critical: '#DC2626',
      info: '#2563EB',
      offline: '#64748B',
    },
  },
  sensorSeries: {
    METHANE: '#4F46E5',
    CO: '#E11D48',
    TEMPERATURE: '#EA580C',
    HUMIDITY: '#0891B2',
    DUST: '#7C3AED',
    AIR_QUALITY: '#0D9488',
  },
  chartColors: {
    primarySeries: '#2563EB',
    secondarySeries: '#0891B2',
    tertiarySeries: '#7C3AED',
    gridLine: '#E2E8F0',
    axisText: '#64748B',
    tooltipBg: '#FFFFFF',
    tooltipBorder: '#CBD5E1',
  },
};
