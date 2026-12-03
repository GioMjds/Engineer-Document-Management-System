import { requireCan } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { AuditLogsWorkspace, type AuditLogItem } from './audit-logs-workspace';
import {
  ENTITY_LABELS,
  actionsFor,
  actionsMatching,
  isCategory,
} from './audit-log-format';

export const metadata = {
  title: 'System Activity Log',
  description:
    'Who did what, and when, across drawings, NOCs, projects, and user administration',
};

const PAGE_SIZE = 25;

// Metadata fields worth searching, such as document numbers and reasons.
const META_SEARCH_KEYS = [
  'title',
  'doc_number',
  'code',
  'name',
  'email',
  'target_email',
  'reason',
  'authorityReference',
];

interface SearchParams {
  page?: string;
  q?: string;
  entity?: string;
  cat?: string;
}

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireCan('audit.view');
  const sp = await searchParams;
  const supabase = await createClient();

  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const entity = sp.entity && sp.entity in ENTITY_LABELS ? sp.entity : '';
  const cat = isCategory(sp.cat) ? sp.cat : 'all';
  const q = (sp.q ?? '')
    .replace(/[,()*%\\]/g, ' ')
    .trim()
    .slice(0, 80);
  const from = (page - 1) * PAGE_SIZE;

  let query = supabase
    .from('audit_log')
    .select(
      `
      id,
      action,
      entity,
      entity_id,
      metadata,
      created_at,
      actor:profiles(id, full_name, email, role)
    `,
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  if (entity) query = query.eq('entity', entity);
  if (cat !== 'all') query = query.in('action', actionsFor(cat));

  if (q) {
    const clauses = [
      `entity_id.ilike.*${q}*`,
      `action.ilike.*${q}*`,
      ...META_SEARCH_KEYS.map((k) => `metadata->>${k}.ilike.*${q}*`),
    ];
    const actions = actionsMatching(q);
    if (actions.length) clauses.push(`action.in.(${actions.join(',')})`);

    const { data: actors } = await supabase
      .from('profiles')
      .select('id')
      .or(`full_name.ilike.*${q}*,email.ilike.*${q}*`)
      .limit(50);
    if (actors?.length)
      clauses.push(`actor_id.in.(${actors.map((a) => a.id).join(',')})`);

    query = query.or(clauses.join(','));
  }

  const countWhere = (actions?: string[]) => {
    const base = supabase
      .from('audit_log')
      .select('id', { count: 'exact', head: true });
    return actions ? base.in('action', actions) : base;
  };

  const [{ data: logs, count, error }, total, risk, reviews, admin] =
    await Promise.all([
      query,
      countWhere(),
      countWhere(actionsFor('risk')),
      countWhere(actionsFor('reviews')),
      countWhere(actionsFor('admin')),
    ]);

  if (error) {
    console.error('Failed to load audit logs:', error.message);
  }

  const formattedLogs: AuditLogItem[] = (logs ?? []).map((row) => ({
    id: row.id,
    action: row.action,
    entity: row.entity,
    entity_id: row.entity_id,
    metadata: (row.metadata as Record<string, unknown>) ?? null,
    created_at: row.created_at,
    actor: Array.isArray(row.actor)
      ? (row.actor[0] ?? null)
      : (row.actor ?? null),
  }));

  return (
    <AuditLogsWorkspace
      logs={formattedLogs}
      matched={count ?? 0}
      page={page}
      pageSize={PAGE_SIZE}
      filters={{ q, entity, cat }}
      stats={{
        total: total.count ?? 0,
        risk: risk.count ?? 0,
        reviews: reviews.count ?? 0,
        admin: admin.count ?? 0,
      }}
    />
  );
}
