import React from 'react';
import { SlidersHorizontal } from 'lucide-react';

export default function FilterBar({ children }) {
  return (
    <div className="mono-card p-3.5 sm:p-4 flex flex-wrap items-center gap-3">
      <SlidersHorizontal className="h-4 w-4 text-[#2563EB] hidden sm:block shrink-0" />
      {children}
    </div>
  );
}
