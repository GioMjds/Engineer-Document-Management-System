export type NotificationKind =
  'permit_lapsed' | 'permit_expiring' | 'review_pending';

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  detail: string;
  href: string;
}

export function getExpiryNotificationKind(daysRemaining: number | null) {
  if (daysRemaining === null || daysRemaining > 14) return null;
  return daysRemaining < 0 ? 'permit_lapsed' : 'permit_expiring';
}
