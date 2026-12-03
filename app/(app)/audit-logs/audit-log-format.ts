export type Tone = 'danger' | 'warn' | 'ok' | 'info' | 'neutral';
export type Group = 'documents' | 'reviews' | 'nocs' | 'admin';
export type Meta = Record<string, unknown>;

interface ActionDef {
  label: string;
  tone: Tone;
  group: Group;
  summary: (m: Meta, entityId: string) => string;
}

const s = (v: unknown, fallback = '-') =>
  v === null || v === undefined || v === '' ? fallback : String(v);
const words = (v: unknown) => s(v).replace(/_/g, ' ');
const doc = (m: Meta, id: string) => s(m.title ?? m.doc_number, id);

// One entry per action written by the app; unknown actions fall back to a generic row.
const ACTIONS: Record<string, ActionDef> = {
  DOCUMENT_UPLOAD: {
    label: 'Document uploaded',
    tone: 'info',
    group: 'documents',
    summary: (m, id) => `Uploaded first revision of "${doc(m, id)}"`,
  },
  DOCUMENT_REVISION_UPLOAD: {
    label: 'Revision uploaded',
    tone: 'info',
    group: 'documents',
    summary: (m, id) =>
      `Uploaded revision ${s(m.new_revision, 'new')} of "${doc(m, id)}"`,
  },
  DOCUMENT_EDIT: {
    label: 'Document edited',
    tone: 'neutral',
    group: 'documents',
    summary: (m, id) => `Edited details of "${doc(m, id)}"`,
  },
  DOCUMENT_ARCHIVE: {
    label: 'Document archived',
    tone: 'warn',
    group: 'documents',
    summary: (m, id) => `Archived "${doc(m, id)}"`,
  },
  DOCUMENT_RESTORE: {
    label: 'Document restored',
    tone: 'ok',
    group: 'documents',
    summary: (m, id) => `Restored "${doc(m, id)}" from the archive`,
  },
  DOCUMENT_PERMANENT_PURGE: {
    label: 'Document purged',
    tone: 'danger',
    group: 'documents',
    summary: (m, id) => `Permanently deleted "${doc(m, id)}"`,
  },
  DOCUMENT_REVIEW_APPROVE: {
    label: 'Drawing approved',
    tone: 'ok',
    group: 'reviews',
    summary: (m, id) =>
      `Approved ${s(m.doc_number, id)} at ${s(m.level)} review${m.escalated ? ' (escalated)' : ''}`,
  },
  DOCUMENT_REVIEW_REJECT: {
    label: 'Drawing rejected',
    tone: 'danger',
    group: 'reviews',
    summary: (m, id) =>
      `Rejected ${s(m.doc_number, id)} at ${s(m.level)} review. Comment: ${s(m.comment)}`,
  },
  NOC_SUBMITTED: {
    label: 'NOC submitted',
    tone: 'info',
    group: 'nocs',
    summary: (m) =>
      `Submitted NOC to authority. Reference: ${s(m.authorityReference)}`,
  },
  NOC_RESUBMITTED: {
    label: 'NOC resubmitted',
    tone: 'info',
    group: 'nocs',
    summary: (m) =>
      `Resubmitted NOC as revision ${s(m.newRevision)}. Earlier rejection: ${s(m.previousRejectionReason)}`,
  },
  NOC_OBTAINED: {
    label: 'NOC obtained',
    tone: 'ok',
    group: 'nocs',
    summary: (m) =>
      m.isPermanent
        ? 'Recorded NOC as obtained (permanent)'
        : `Recorded NOC as obtained. Expires: ${s(m.expiryDate)}`,
  },
  NOC_REJECTED: {
    label: 'NOC rejected',
    tone: 'danger',
    group: 'nocs',
    summary: (m) => `Authority rejected NOC. Reason: ${s(m.rejectionReason)}`,
  },
  NOC_FEE_RECORDED: {
    label: 'NOC fee recorded',
    tone: 'info',
    group: 'nocs',
    summary: (m) =>
      `Recorded NOC fee ${s(m.paymentFee)}, paid by ${words(m.payerType)}`,
  },
  NOC_SEQUENCE_OVERRIDE: {
    label: 'Sequence override',
    tone: 'warn',
    group: 'nocs',
    summary: (m) =>
      `Skipped the NOC prerequisite order. Reason: ${s(m.reason)}`,
  },
  NOC_REQUIREMENT_ADDED: {
    label: 'Requirement added',
    tone: 'neutral',
    group: 'nocs',
    summary: (m) => `Added NOC requirement "${s(m.title)}"`,
  },
  NOC_REQUIREMENT_TOGGLED: {
    label: 'Requirement updated',
    tone: 'neutral',
    group: 'nocs',
    summary: (m) =>
      `Marked requirement "${s(m.title)}" as ${m.is_satisfied ? 'satisfied' : 'not satisfied'}`,
  },
  NOC_REQUIREMENT_DELETED: {
    label: 'Requirement deleted',
    tone: 'warn',
    group: 'nocs',
    summary: (m) => `Deleted NOC requirement "${s(m.title)}"`,
  },
  NOC_EXPIRY_NOTIFIED: {
    label: 'Expiry reminder sent',
    tone: 'neutral',
    group: 'nocs',
    summary: (m) => `Sent NOC expiry reminder (${words(m.group)})`,
  },
  NOC_EMAIL_FAILED: {
    label: 'NOC email failed',
    tone: 'danger',
    group: 'nocs',
    summary: (m) =>
      `Could not send "${words(m.event)}" email. Error: ${s(m.error)}`,
  },
  USER_INVITE: {
    label: 'User invited',
    tone: 'info',
    group: 'admin',
    summary: (m) => `Invited ${s(m.email)} as ${s(m.role)}`,
  },
  USER_INVITE_RESENT: {
    label: 'Invite resent',
    tone: 'neutral',
    group: 'admin',
    summary: (m) => `Resent invitation to ${s(m.email)}`,
  },
  USER_ROLE_UPDATE: {
    label: 'Role changed',
    tone: 'warn',
    group: 'admin',
    summary: (m, id) =>
      `Changed role of ${s(m.target_email, id)} from ${s(m.previous_role)} to ${s(m.new_role)}`,
  },
  USER_UPDATE: {
    label: 'User updated',
    tone: 'neutral',
    group: 'admin',
    summary: (m, id) => {
      const who = s(m.target_email, id);
      if (m.self_service) return `${who} updated their own profile`;
      const changes: string[] = [];
      if (m.previous_name !== m.new_name)
        changes.push(`name to "${s(m.new_name)}"`);
      if (m.previous_role !== m.new_role)
        changes.push(`role to ${s(m.new_role)}`);
      if (m.previous_active !== m.new_active)
        changes.push(m.new_active ? 'status to active' : 'status to inactive');
      return changes.length
        ? `Changed ${who}: ${changes.join(', ')}`
        : `Saved profile of ${who} with no changes`;
    },
  },
  USER_PASSWORD_CHANGE: {
    label: 'Password changed',
    tone: 'neutral',
    group: 'admin',
    summary: (m, id) => `${s(m.target_email, id)} changed their own password`,
  },
  USER_DEACTIVATE: {
    label: 'User deactivated',
    tone: 'danger',
    group: 'admin',
    summary: (m, id) => `Deactivated account of ${s(m.target_email, id)}`,
  },
  USER_REACTIVATE: {
    label: 'User reactivated',
    tone: 'ok',
    group: 'admin',
    summary: (m, id) => `Reactivated account of ${s(m.target_email, id)}`,
  },
  PROJECT_CREATE: {
    label: 'Project created',
    tone: 'info',
    group: 'admin',
    summary: (m) =>
      `Created project ${s(m.code)} "${s(m.name)}" with ${s(m.instantiated_nocs_count, '0')} NOCs`,
  },
  PROJECT_UPDATE: {
    label: 'Project updated',
    tone: 'neutral',
    group: 'admin',
    summary: (m, id) => `Updated project ${s(m.code, id)}`,
  },
  PROJECT_MEMBERS_UPDATE: {
    label: 'Team updated',
    tone: 'neutral',
    group: 'admin',
    summary: (m) => `Set project team to ${s(m.members_count, '0')} members`,
  },
  PROJECT_ARCHIVE: {
    label: 'Project archived',
    tone: 'warn',
    group: 'admin',
    summary: (m, id) => `Archived project ${s(m.code, id)} "${s(m.name)}"`,
  },
  PROJECT_RESTORE: {
    label: 'Project restored',
    tone: 'ok',
    group: 'admin',
    summary: (m, id) => `Restored project ${s(m.code, id)} "${s(m.name)}"`,
  },
  PROJECT_PURGE: {
    label: 'Project purged',
    tone: 'danger',
    group: 'admin',
    summary: (m, id) =>
      `Permanently deleted project ${s(m.code, id)} "${s(m.name)}"`,
  },
  UPDATE_PROJECT_MILESTONES: {
    label: 'Milestones updated',
    tone: 'neutral',
    group: 'admin',
    summary: (m, id) => `Updated milestones of project ${s(m.projectCode, id)}`,
  },
  ADVANCE_PROJECT_STAGE: {
    label: 'Stage advanced',
    tone: 'info',
    group: 'admin',
    summary: (m, id) =>
      `Moved project ${s(m.projectCode, id)} from ${words(m.previousStage)} to ${words(m.newStage)}`,
  },
  UPDATE_PROJECT_DISCIPLINE_STATUS: {
    label: 'Discipline status updated',
    tone: 'neutral',
    group: 'admin',
    summary: (m, id) =>
      `Updated discipline status of project ${s(m.projectCode, id)}`,
  },
  MASTER_AUTHORITY_CREATE: {
    label: 'Authority added',
    tone: 'info',
    group: 'admin',
    summary: (m) =>
      `Added master authority "${s(m.name)}" (${s(m.jurisdiction)})`,
  },
  MASTER_AUTHORITY_UPDATE: {
    label: 'Authority edited',
    tone: 'neutral',
    group: 'admin',
    summary: (m) =>
      `Edited master authority "${s(m.name)}" (${s(m.jurisdiction)})`,
  },
  MASTER_AUTHORITY_DELETE: {
    label: 'Authority deleted',
    tone: 'danger',
    group: 'admin',
    summary: (_m, id) => `Deleted master authority ${id}`,
  },
  REVIEWING_AUTHORITY_CREATE: {
    label: 'Reviewer added',
    tone: 'info',
    group: 'admin',
    summary: (m) => `Added reviewing authority "${s(m.name)}"`,
  },
  REVIEWING_AUTHORITY_UPDATE: {
    label: 'Reviewer edited',
    tone: 'neutral',
    group: 'admin',
    summary: (m) => `Edited reviewing authority "${s(m.name)}"`,
  },
  REVIEWING_AUTHORITY_DELETE: {
    label: 'Reviewer deleted',
    tone: 'danger',
    group: 'admin',
    summary: (_m, id) => `Deleted reviewing authority ${id}`,
  },
};

export const ENTITY_LABELS: Record<string, string> = {
  documents: 'Document',
  project_nocs: 'NOC',
  project_noc_requirements: 'NOC requirement',
  profiles: 'User',
  projects: 'Project',
  master_authorities: 'Master authority',
  reviewing_authorities: 'Reviewing authority',
};

export const entityLabel = (entity: string) =>
  ENTITY_LABELS[entity] ?? words(entity);

// Fallback: "SOME_ACTION" -> "Some action".
const humanize = (action: string) => {
  const t = action.toLowerCase().replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export const actionLabel = (action: string) =>
  ACTIONS[action]?.label ?? humanize(action);

export const actionTone = (action: string): Tone =>
  ACTIONS[action]?.tone ?? 'neutral';

export const actionGroup = (action: string): Group | null =>
  ACTIONS[action]?.group ?? null;

// High-risk = destructive or rule-bypassing actions admins should notice.
export const isHighRisk = (action: string) => {
  const tone = actionTone(action);
  return tone === 'danger' || tone === 'warn';
};

export function summarize(
  action: string,
  metadata: Meta | null,
  entityId: string,
): string {
  const m = metadata ?? {};
  const def = ACTIONS[action];
  if (def) return def.summary(m, entityId);
  return Object.keys(m).length > 0 ? JSON.stringify(m) : humanize(action);
}

// Turn "previous_role" or "newRevision" into "Previous role" / "New revision".
export function humanizeKey(key: string) {
  const t = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '-';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export type Category = 'all' | 'risk' | Group;

export const CATEGORIES = [
  ['all', 'All events'],
  ['risk', 'High risk'],
  ['documents', 'Documents'],
  ['reviews', 'Reviews'],
  ['nocs', 'NOCs'],
  ['admin', 'Admin & users'],
] satisfies ReadonlyArray<readonly [Category, string]>;

export const isCategory = (v: unknown): v is Category =>
  CATEGORIES.some(([key]) => key === v);

// Action keys behind a category chip, used for the database filter.
export const actionsFor = (cat: Category): string[] =>
  Object.keys(ACTIONS).filter((a) =>
    cat === 'risk' ? isHighRisk(a) : ACTIONS[a].group === cat,
  );

// Action keys whose readable label contains the text, so "role changed" finds USER_ROLE_UPDATE.
export const actionsMatching = (text: string): string[] => {
  const t = text.toLowerCase();
  return Object.keys(ACTIONS).filter((a) =>
    ACTIONS[a].label.toLowerCase().includes(t),
  );
};

// Shorten UUIDs for display; keep short ids and project codes whole.
export const shortId = (id: string) =>
  id.length > 12 ? `${id.slice(0, 8)}...` : id;
