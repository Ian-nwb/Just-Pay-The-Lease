import React, { useEffect, useState } from 'react';
import { LANDLORD_TIPS } from '../../utils/dashboardTips';

const LAST_TIP = 'jptl_last_dashboard_tip';

/** A random tip, never the one shown last time. */
const pickTip = (tips) => {
  let last = null;
  try { last = localStorage.getItem(LAST_TIP); } catch { /* storage blocked: a repeat is fine */ }
  const choices = tips.filter((tip) => tip !== last);
  return choices[Math.floor(Math.random() * choices.length)];
};

/** Overview title for the landlord and tenant portals, with a tip that changes each time the dashboard is opened. */
export function DashboardHeading({ tips = LANDLORD_TIPS, action = null }) {
  const [tip] = useState(() => pickTip(tips));
  // Saved after rendering, so it is always the tip that was really shown.
  useEffect(() => { try { localStorage.setItem(LAST_TIP, tip); } catch { /* storage blocked */ } }, [tip]);
  return (
    <div className="flex shrink-0 items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="title-page">Dashboard</h1>
        <p className="mt-0.5 pl-0.5 text-xs text-ink-muted">{tip}</p>
      </div>
      {action}
    </div>
  );
}
