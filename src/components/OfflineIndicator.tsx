import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-[85] inline-flex items-center gap-2 rounded-md border border-amber-500/40 bg-[#171C26]/95 px-3.5 py-2 text-xs font-medium text-amber-200 backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5" />
      Offline — viewing cached content
    </div>
  );
};
