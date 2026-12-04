import React from 'react';

export default function ChartPanel({ title, subtitle, icon: Icon, actions, children, heightClass = 'h-64' }) {
  return (
    <div className="mono-card p-5 flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
            {Icon && (
              <span className="p-1.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] shrink-0">
                <Icon className="h-3.5 w-3.5" />
              </span>
            )}
            <span>{title}</span>
          </h2>
          {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      <div className={`w-full ${heightClass}`}>{children}</div>
    </div>
  );
}
