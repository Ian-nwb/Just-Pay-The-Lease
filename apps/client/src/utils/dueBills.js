/** Unpaid bills that are overdue or due within a week, longest overdue first. Payments waiting for review are left out: those need the landlord, not the tenant. */
export const dueBills = (payments = []) => payments
  .filter((p) => p.dueState && p.tenant && p.reviewStatus !== 'pending_review')
  .sort((a, b) => a.daysUntilDue - b.daysUntilDue);

/** Badge class and label for each due state. */
export const DUE_BADGE = { overdue: ['badge-danger', 'Overdue'], near_due: ['badge-warning', 'Near due date'] };
