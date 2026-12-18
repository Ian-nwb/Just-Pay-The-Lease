import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

/** Opens a private file in a new tab. The tab opens first, so the browser doesn't block it. */
export const FileButton = ({ load, label = 'View receipt' }) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    const tab = window.open('', '_blank');
    setBusy(true);
    try {
      const url = URL.createObjectURL(await load());
      if (tab) tab.location = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      tab?.close();
      toast.error(err.message || 'Could not open the file.');
    } finally {
      setBusy(false);
    }
  };
  return <button type="button" disabled={busy} onClick={open} className="btn btn-secondary btn-sm"><ExternalLink className="h-3.5 w-3.5" />{label}</button>;
};
