'use client';

import {
  useState,
  useMemo,
  useTransition,
  useCallback,
  useEffect,
  useRef,
  memo,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Download,
  Shield,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  CATEGORIES,
  ENTITY_LABELS,
  actionLabel,
  actionTone,
  entityLabel,
  formatValue,
  humanizeKey,
  summarize,
  type Category,
  type Tone,
} from './audit-log-format';

export interface AuditLogActor {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entity: string;
  entity_id: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  actor: AuditLogActor | null;
}

export interface AuditLogStats {
  total: number;
  risk: number;
  reviews: number;
  admin: number;
}

interface Filters {
  q: string;
  entity: string;
  cat: Category;
}

type FilterPatch = Partial<Filters> & { page?: number };

interface AuditLogsWorkspaceProps {
  logs: AuditLogItem[];
  matched: number;
  page: number;
  pageSize: number;
  filters: Filters;
  stats: AuditLogStats;
}

interface AuditLogRow {
  log: AuditLogItem;
  summary: string;
  date: Date;
}

const COPY_FEEDBACK_MS = 2000;

const TONE_CLASS = {
  danger: 'border-destructive/40 bg-destructive/10 text-destructive',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  ok: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  info: 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  neutral: 'border-border bg-muted/40 text-muted-foreground',
} satisfies Record<Tone, string>;

const STAT_ITEMS = [
  { key: 'total', label: 'Total events', tone: 'text-foreground' },
  { key: 'risk', label: 'High risk', tone: 'text-destructive' },
  {
    key: 'reviews',
    label: 'Reviews',
    tone: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    key: 'admin',
    label: 'Admin changes',
    tone: 'text-amber-600 dark:text-amber-400',
  },
] satisfies ReadonlyArray<{
  key: keyof AuditLogStats;
  label: string;
  tone: string;
}>;

// UTC keeps server and client renders identical and matches the "UTC" label.
const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'UTC',
});

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

function buildCsv(rows: ReadonlyArray<AuditLogRow>): string {
  const headers = [
    'Timestamp (UTC)',
    'Actor',
    'Email',
    'Role',
    'Event',
    'Record type',
    'Record ID',
    'Description',
  ];
  const lines = rows.map(({ log, summary, date }) =>
    [
      date.toISOString(),
      log.actor?.full_name ?? 'System',
      log.actor?.email ?? '',
      log.actor?.role ?? 'system',
      actionLabel(log.action),
      entityLabel(log.entity),
      log.entity_id,
      summary,
    ]
      .map(csvCell)
      .join(','),
  );
  // Leading BOM lets Excel detect UTF-8 reliably.
  return '\uFEFF' + [headers.join(','), ...lines].join('\n');
}

function downloadCsv(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function useCopyToClipboard() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = useCallback(async (text: string, id: string) => {
    const clip =
      typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clip) return;
    try {
      await clip.writeText(text);
      setCopiedId(id);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopiedId(null), COPY_FEEDBACK_MS);
    } catch {
      console.warn('Failed to copy to clipboard');
    }
  }, []);

  return { copiedId, copy };
}

function useFilterNavigation(filters: Filters) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const go = useCallback(
    (patch: FilterPatch) => {
      const next = { ...filters, page: 1, ...patch };
      const params = new URLSearchParams();
      if (next.q) params.set('q', next.q);
      if (next.entity) params.set('entity', next.entity);
      if (next.cat !== 'all') params.set('cat', next.cat);
      if (next.page > 1) params.set('page', String(next.page));
      startTransition(() => router.push(`?${params}`));
    },
    [filters, router, startTransition],
  );

  return { go, isPending };
}

const StatCard = memo(function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 shadow-2xs">
      <p className={`text-xs font-medium ${tone}`}>{label}</p>
      <p className={`text-2xl font-bold mt-1 ${tone}`}>{value}</p>
    </div>
  );
});

const StatsSection = memo(function StatsSection({
  stats,
}: {
  stats: AuditLogStats;
}) {
  return (
    <section
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      aria-label="Activity summary"
    >
      {STAT_ITEMS.map(({ key, label, tone }) => (
        <StatCard key={key} label={label} value={stats[key]} tone={tone} />
      ))}
    </section>
  );
});

const FilterBar = memo(function FilterBar({
  filters,
  onNavigate,
}: {
  filters: Filters;
  onNavigate: (patch: FilterPatch) => void;
}) {
  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 shadow-2xs"
      aria-label="Filters"
    >
      <div className="flex flex-col sm:flex-row gap-3">
        <form
          role="search"
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            const q = new FormData(e.currentTarget).get('q');
            onNavigate({ q: typeof q === 'string' ? q.trim() : '' });
          }}
        >
          <Search
            className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            key={filters.q}
            name="q"
            type="search"
            defaultValue={filters.q}
            placeholder="Search person, event, document number, project, or reason, then press Enter..."
            className="pl-9 text-xs h-9"
            aria-label="Search activity"
          />
        </form>
        <select
          value={filters.entity}
          onChange={(e) => onNavigate({ entity: e.target.value })}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label="Filter by record type"
        >
          <option value="">All record types</option>
          {Object.entries(ENTITY_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs border-t border-border/50">
        <span className="text-muted-foreground mr-1 text-[11px] font-medium">
          Show:
        </span>
        {CATEGORIES.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => onNavigate({ cat: key })}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
              filters.cat === key
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
            aria-pressed={filters.cat === key}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
});

const ActionBadge = memo(function ActionBadge({ action }: { action: string }) {
  return (
    <Badge
      variant="outline"
      className={`text-[11px] font-medium whitespace-nowrap ${TONE_CLASS[actionTone(action)]}`}
    >
      {actionLabel(action)}
    </Badge>
  );
});

const EmptyState = memo(function EmptyState({
  hasFilters,
}: {
  hasFilters: boolean;
}) {
  return (
    <TableRow>
      <TableCell colSpan={5} className="h-40 text-center">
        <div className="flex flex-col items-center justify-center text-muted-foreground">
          <Shield
            className="h-8 w-8 stroke-1 text-muted-foreground/60 mb-2"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-foreground">
            No activity found
          </p>
          <p className="text-xs mt-0.5">
            {hasFilters
              ? 'Try different search terms or filters.'
              : 'Actions will appear here as they happen.'}
          </p>
        </div>
      </TableCell>
    </TableRow>
  );
});

const LogRow = memo(function LogRow({
  row,
  onView,
}: {
  row: AuditLogRow;
  onView: (log: AuditLogItem) => void;
}) {
  const { log, summary, date } = row;
  return (
    <TableRow className="hover:bg-muted/40 transition-colors align-top">
      <TableCell className="text-xs whitespace-nowrap">
        <time dateTime={log.created_at}>
          <div className="font-medium text-foreground">
            {dateFmt.format(date)}
          </div>
          <div className="text-[11px] text-muted-foreground font-mono">
            {timeFmt.format(date)}
          </div>
        </time>
      </TableCell>
      <TableCell>
        <div className="text-xs">
          <div className="font-medium text-foreground flex items-center gap-1.5">
            {log.actor?.full_name}
            {log.actor?.role && (
              <span className="text-[10px] uppercase px-1 rounded bg-muted text-muted-foreground">
                {log.actor.role}
              </span>
            )}
          </div>
          {log.actor?.email && (
            <div className="text-[11px] text-muted-foreground truncate max-w-48">
              {log.actor.email}
            </div>
          )}
        </div>
      </TableCell>
      <TableCell className="text-xs">
        <ActionBadge action={log.action} />
        <p className="mt-1 leading-relaxed text-foreground line-clamp-2">
          {summary}
        </p>
      </TableCell>
      <TableCell className="text-xs">
        <div className="font-medium text-foreground">
          {entityLabel(log.entity)}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onView(log)}
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
          aria-label={`View details: ${actionLabel(log.action)}`}
        >
          View
        </Button>
      </TableCell>
    </TableRow>
  );
});

const Pagination = memo(function Pagination({
  matched,
  page,
  pageCount,
  firstRow,
  lastRow,
  isPending,
  onNavigate,
}: {
  matched: number;
  page: number;
  pageCount: number;
  firstRow: number;
  lastRow: number;
  isPending: boolean;
  onNavigate: (patch: FilterPatch) => void;
}) {
  return (
    <nav
      className="flex items-center justify-between gap-3 border-t border-border px-3.5 py-2.5 text-xs text-muted-foreground"
      aria-label="Pagination"
    >
      <p aria-live="polite">
        {matched === 0
          ? '0 events'
          : `Showing ${firstRow}-${lastRow} of ${matched}`}
      </p>
      <div className="flex items-center gap-2">
        <span>
          Page {page} of {pageCount}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          disabled={page <= 1 || isPending}
          onClick={() => onNavigate({ page: page - 1 })}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Prev
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          disabled={page >= pageCount || isPending}
          onClick={() => onNavigate({ page: page + 1 })}
          aria-label="Next page"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
});

const LogDetailsDialog = memo(function LogDetailsDialog({
  log,
  isMetadataCopied,
  onCopy,
  onClose,
}: {
  log: AuditLogItem | null;
  isMetadataCopied: boolean;
  onCopy: (text: string, id: string) => void;
  onClose: () => void;
}) {
  const summary = useMemo(
    () => (log ? summarize(log.action, log.metadata, log.entity_id) : ''),
    [log],
  );
  const meta = useMemo(() => Object.entries(log?.metadata ?? {}), [log]);
  const created = useMemo(() => (log ? new Date(log.created_at) : null), [log]);

  return (
    <Dialog
      open={!!log}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-xl">
        {log && created && (
          <>
            <DialogHeader>
              <DialogTitle className="text-base font-bold">
                {actionLabel(log.action)}
              </DialogTitle>
              <DialogDescription className="text-xs text-foreground">
                {summary}
              </DialogDescription>
            </DialogHeader>

            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 text-xs">
              <dt className="text-muted-foreground">When</dt>
              <dd>
                {dateFmt.format(created)} {timeFmt.format(created)} UTC
              </dd>
              <dt className="text-muted-foreground">Who</dt>
              <dd>
                {log.actor?.full_name ?? 'System (automatic)'}
                {log.actor?.email && ` (${log.actor.email})`}
                {log.actor?.role && ` - ${log.actor.role}`}
              </dd>
              <dt className="text-muted-foreground">Record</dt>
              <dd>
                {entityLabel(log.entity)}{' '}
                <span className="font-mono text-[11px] break-all">
                  {log.entity_id}
                </span>
              </dd>
              {meta.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{humanizeKey(k)}</dt>
                  <dd className="wrap-break-word">{formatValue(v)}</dd>
                </div>
              ))}
            </dl>

            <details className="text-xs">
              <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
                Raw data
              </summary>
              <div className="mt-2 flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    onCopy(JSON.stringify(log.metadata, null, 2), 'metadata')
                  }
                >
                  {isMetadataCopied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy JSON
                    </>
                  )}
                </Button>
              </div>
              <pre className="mt-1 p-3 rounded border border-border bg-muted/40 font-mono text-[11px] text-foreground overflow-x-auto max-h-60 leading-relaxed">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Event ID: <code className="font-mono">{log.id}</code>
              </p>
            </details>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
});

export function AuditLogsWorkspace({
  logs,
  matched,
  page,
  pageSize,
  filters,
  stats,
}: AuditLogsWorkspaceProps) {
  const { copiedId, copy } = useCopyToClipboard();
  const { go, isPending } = useFilterNavigation(filters);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const rows = useMemo<AuditLogRow[]>(
    () =>
      logs.map((log) => ({
        log,
        summary: summarize(log.action, log.metadata, log.entity_id),
        date: new Date(log.created_at),
      })),
    [logs],
  );

  const pageCount = Math.max(1, Math.ceil(matched / pageSize));
  const firstRow = matched === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRow = (page - 1) * pageSize + rows.length;
  const hasFilters = !!filters.q || !!filters.entity || filters.cat !== 'all';

  const handleExportCsv = useCallback(() => {
    downloadCsv(
      buildCsv(rows),
      `cvtec-edms-audit-log-${new Date().toISOString().slice(0, 10)}.csv`,
    );
  }, [rows]);

  const closeDialog = useCallback(() => setSelectedLog(null), []);

  return (
    <main className="space-y-6" aria-label="System activity log">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              System Activity Log
            </h1>
            <Badge
              variant="outline"
              className="text-[11px] font-mono border-primary/30 text-primary"
            >
              Read-only
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Who did what, and when: drawings, NOCs, projects, and user
            administration, newest first.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={rows.length === 0}
          className="h-8 gap-1.5 text-xs font-medium"
          aria-label="Export this page of events to CSV"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export this page ({rows.length})
        </Button>
      </header>

      <StatsSection stats={stats} />

      <FilterBar filters={filters} onNavigate={go} />

      <section
        className={`rounded-lg border border-border bg-card shadow-2xs overflow-hidden transition-opacity ${
          isPending ? 'opacity-60' : ''
        }`}
        aria-label="Activity records"
        aria-busy={isPending}
      >
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30">
              <TableHead className="w-40 text-xs font-semibold">
                When (UTC)
              </TableHead>
              <TableHead className="w-52 text-xs font-semibold">Who</TableHead>
              <TableHead className="text-xs font-semibold">
                What happened
              </TableHead>
              <TableHead className="w-32 text-xs font-semibold">
                Record Type
              </TableHead>
              <TableHead className="w-20 text-right text-xs font-semibold">
                Details
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <EmptyState hasFilters={hasFilters} />
            ) : (
              rows.map((row) => (
                <LogRow key={row.log.id} row={row} onView={setSelectedLog} />
              ))
            )}
          </TableBody>
        </Table>
        <Pagination
          matched={matched}
          page={page}
          pageCount={pageCount}
          firstRow={firstRow}
          lastRow={lastRow}
          isPending={isPending}
          onNavigate={go}
        />
      </section>

      <LogDetailsDialog
        log={selectedLog}
        isMetadataCopied={copiedId === 'metadata'}
        onCopy={copy}
        onClose={closeDialog}
      />
    </main>
  );
}
