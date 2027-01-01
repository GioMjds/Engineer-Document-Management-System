import { z } from 'zod';

export const MAX_FILE_SIZE = 50 * 1024 * 1024;

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

export const documentMetaSchema = z.object({
  doc_number: z.string().trim().min(1, 'Document number is required').max(50),
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(1000).optional(),
});

export type DocumentMeta = z.infer<typeof documentMetaSchema>;

export function sanitizeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export const LOD_LEVELS = ['LOD100', 'LOD200', 'LOD300', 'LOD350', 'LOD400', 'LOD500'] as const;
export type LodLevel = (typeof LOD_LEVELS)[number];

export const BIM_SIGNOFF_STATUSES = ['not_required', 'pending', 'signed_off', 'rejected'] as const;
export type BimSignoffStatus = (typeof BIM_SIGNOFF_STATUSES)[number];

export const BIM_SIGNOFF_LABELS: Record<BimSignoffStatus, string> = {
  not_required: 'Not required',
  pending: 'Pending',
  signed_off: 'Signed off',
  rejected: 'Rejected',
};

export function isLodLevel(value: string): value is LodLevel {
  return (LOD_LEVELS as readonly string[]).includes(value);
}

export function isBimSignoffStatus(value: string): value is BimSignoffStatus {
  return (BIM_SIGNOFF_STATUSES as readonly string[]).includes(value);
}
