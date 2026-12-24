import React from 'react';
import { motion } from 'framer-motion';
import EmptyState from './EmptyState';
import { DURATION, EASE } from '../utils/motion';

export default function DataTable({
  columns = [],
  data = [],
  keyField = '_id',
  onRowClick,
  selectedKey,
  emptyTitle = 'No matching records',
  emptyDescription = 'Adjust your active filters or wait for telemetry updates.',
}) {
  if (!data || data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="mono-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px] border-collapse">
          <thead className="bg-[#FAFAFA] text-[#52525B] border-b border-[#E4E4E7]">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 font-semibold uppercase tracking-wider text-[11px] whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4E4E7]">
            {data.map((row, idx) => {
              const rowKey = row[keyField] ?? idx;
              const isSelected = selectedKey && rowKey === selectedKey;
              return (
                <motion.tr
                  key={rowKey}
                  initial={false}
                  animate={{ opacity: 1 }}
                  transition={{ duration: DURATION.fast, ease: EASE.standard }}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`transition-colors duration-150 ${
                    onRowClick ? 'cursor-pointer hover:bg-[#FAFAFA]' : 'hover:bg-[#FAFAFA]/70'
                  } ${isSelected ? 'bg-[#FAFAFA] ring-1 ring-inset ring-[#18181B]/20' : ''}`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 text-[#09090B] ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      } ${col.className || ''}`}
                    >
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
