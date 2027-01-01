'use client';

import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { uploadDocumentRevision } from '@/app/actions/documents';
import {
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPES,
  LOD_LEVELS,
  BIM_SIGNOFF_STATUSES,
  BIM_SIGNOFF_LABELS,
} from '@/lib/documents';

interface DocumentRevisionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: {
    id: string;
    doc_number: string;
    title: string;
    revision: string;
  };
}

interface RevisionFormValues {
  file?: FileList;
  bim_model_version: string;
  lod_level: string;
  bim_signoff_status: string;
}

export function DocumentRevisionModal({
  open,
  onOpenChange,
  document,
}: DocumentRevisionModalProps) {
  const router = useRouter();

  const currentRev = document.revision || 'R00';
  const match = currentRev.match(/^R(\d+)$/i);
  const nextRev = match
    ? `R${String(parseInt(match[1], 10) + 1).padStart(2, '0')}`
    : 'R01';

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RevisionFormValues>({
    defaultValues: {
      bim_model_version: '',
      lod_level: '',
      bim_signoff_status: '',
    },
  });

  async function onSubmit(values: RevisionFormValues) {
    const file = values.file?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    if (values.bim_model_version.trim()) {
      formData.append('bim_model_version', values.bim_model_version.trim());
    }
    if (values.lod_level) formData.append('lod_level', values.lod_level);
    if (values.bim_signoff_status) {
      formData.append('bim_signoff_status', values.bim_signoff_status);
    }

    const result = await uploadDocumentRevision(document.id, formData);

    if (!result.success) {
      toast.error(result.error || 'Failed to upload revision.');
      return;
    }

    toast.success(
      `Uploaded revision ${result.newRevision || nextRev}. Status set to submitted.`,
    );
    reset();
    onOpenChange(false);
    router.refresh();
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) reset();
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Upload New Revision</DialogTitle>
          <DialogDescription>
            Advance document from{' '}
            <span className="font-semibold text-foreground">{currentRev}</span>{' '}
            to <span className="font-semibold text-[#02a9d3]">{nextRev}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-2">
          <div className="rounded-md border border-border bg-muted/40 p-3 space-y-1 text-xs">
            <div>
              <span className="text-muted-foreground">Document:</span>{' '}
              <span className="font-mono font-medium">
                {document.doc_number}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Title:</span>{' '}
              <span className="font-medium text-foreground">
                {document.title}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">
                New Target Revision:
              </span>{' '}
              <span className="font-semibold text-[#02a9d3]">{nextRev}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="revision-bim_model_version">
                BIM Model Version (Optional)
              </Label>
              <Input
                id="revision-bim_model_version"
                placeholder="Leave blank to keep current"
                {...register('bim_model_version')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="revision-lod_level">LOD (Optional)</Label>
              <select
                id="revision-lod_level"
                {...register('lod_level')}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Keep current</option>
                {LOD_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="revision-bim_signoff_status">
              BIM Sign-off (Optional)
            </Label>
            <select
              id="revision-bim_signoff_status"
              {...register('bim_signoff_status')}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">Keep current</option>
              {BIM_SIGNOFF_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {BIM_SIGNOFF_LABELS[status]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="revision-file">Replacement Drawing / File *</Label>
            <Input
              id="revision-file"
              type="file"
              accept={ALLOWED_MIME_TYPES.join(',')}
              {...register('file', {
                validate: (files) => {
                  if (!files?.[0])
                    return 'Please choose a revised file to upload.';
                  if (files[0].size > MAX_FILE_SIZE)
                    return 'File exceeds 50 MB limit.';
                  return true;
                },
              })}
            />
            {errors.file?.message && (
              <p className="text-xs text-destructive">{errors.file.message}</p>
            )}
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-[#02a9d3] hover:bg-[#0194b8] text-white"
            >
              {isSubmitting ? 'Uploading...' : `Submit ${nextRev}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
