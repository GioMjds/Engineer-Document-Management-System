import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { can } from '@/lib/permissions';
import { calculateDaysRemaining } from '@/lib/noc-tracker';
import {
  getExpiryNotificationKind,
  type NotificationItem,
} from '@/lib/notifications';

export async function getNotifications(
  role: string | null | undefined,
): Promise<NotificationItem[]> {
  const supabase = await createClient();
  const items: NotificationItem[] = [];

  const { data: nocs } = await supabase
    .from('project_nocs')
    .select('id, description, expiry_date, projects!inner(code, archived_at)')
    .in('status_code', ['approved', 'expired'])
    .not('expiry_date', 'is', null)
    .is('projects.archived_at', null)
    .order('expiry_date', { ascending: true })
    .limit(50);

  const expiryItems = (nocs ?? []).flatMap((noc) => {
    const days = calculateDaysRemaining(noc.expiry_date);
    const kind = getExpiryNotificationKind(days);
    if (!kind || !noc.projects) return [];
    const code = noc.projects.code;
    return [
      {
        days: days ?? 0,
        item: {
          id: `noc-${noc.id}`,
          kind,
          title: noc.description,
          detail:
            kind === 'permit_lapsed'
              ? `#${code} · lapsed ${Math.abs(days ?? 0)}d ago`
              : `#${code} · expires in ${days}d (${noc.expiry_date})`,
          href: `/noc-tracker/${code}`,
        } satisfies NotificationItem,
      },
    ];
  });
  expiryItems.sort((a, b) => a.days - b.days);
  items.push(...expiryItems.map((entry) => entry.item));

  if (can(role, 'review.queue')) {
    const { data: docs } = await supabase
      .from('documents')
      .select('id, doc_number, status, projects(code)')
      .in('status', ['submitted', 'escalated'])
      .order('created_at', { ascending: false })
      .limit(10);

    for (const doc of docs ?? []) {
      const project = Array.isArray(doc.projects)
        ? doc.projects[0]
        : doc.projects;
      items.push({
        id: `review-${doc.id}`,
        kind: 'review_pending',
        title: doc.doc_number,
        detail: `${doc.status === 'submitted' ? 'RE' : 'AM'} review · Project #${project?.code ?? '-'}`,
        href: '/review',
      });
    }
  }

  return items;
}
