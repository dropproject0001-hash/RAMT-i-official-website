import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { formatTimestamp, type ActivityLogRecord } from '../../lib/types';

export const AdminActivityLogs: React.FC<{ logs: ActivityLogRecord[] }> = ({ logs }) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) =>
      `${l.action} ${l.entityType} ${l.summary} ${l.actorEmail}`.toLowerCase().includes(q),
    );
  }, [logs, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Activity Logs
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Immutable audit trail of every administrative create, update, publish, upload, and delete event.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7C91]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter logs..."
            className="w-full rounded-md border border-[#252D3C] bg-[#11151D] pl-9 pr-3 py-2 text-sm text-[#E8ECF2]"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#11151D]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#252D3C] bg-[#0B0E14] text-xs font-medium text-[#93A0B4]">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Summary</th>
              <th className="px-4 py-3 hidden md:table-cell">Actor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2736]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-[#93A0B4]">
                  No activity logs found.
                </td>
              </tr>
            ) : (
              filtered.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono-nums text-xs text-[#93A0B4] whitespace-nowrap">
                    {formatTimestamp(log.createdAt)}
                  </td>
                  <td className="px-4 py-3 font-mono-nums text-xs text-[#52A0FF] whitespace-nowrap">
                    {log.action} · {log.entityType}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#E8ECF2]">{log.summary}</td>
                  <td className="px-4 py-3 text-xs text-[#6E7C91] hidden md:table-cell">{log.actorEmail}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
