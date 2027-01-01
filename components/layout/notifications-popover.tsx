'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Route } from 'next';
import {
  AlertOctagon,
  Bell,
  CheckCircle2,
  CheckSquare,
  Clock,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PushToggle } from '@/components/pwa/push-toggle';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { NotificationItem, NotificationKind } from '@/lib/notifications';

const KIND_META = {
  permit_lapsed: { icon: AlertOctagon, className: 'text-destructive' },
  permit_expiring: { icon: Clock, className: 'text-amber-600' },
  review_pending: { icon: CheckSquare, className: 'text-[#02a9d3]' },
} satisfies Record<NotificationKind, { icon: LucideIcon; className: string }>;

export function NotificationsPopover({
  items = [],
}: {
  items?: NotificationItem[];
}) {
  const [open, setOpen] = useState(false);
  const hasItems = items.length > 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="relative size-8.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors"
                  aria-label={
                    hasItems
                      ? `Notifications, ${items.length} pending`
                      : 'Notifications, nothing pending'
                  }
                  aria-expanded={open}
                >
                  <Bell className="size-4" />
                  {hasItems && (
                    <span
                      className="absolute top-1.5 right-1.5 flex size-2"
                      aria-hidden="true"
                    >
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-cyan opacity-60 motion-reduce:hidden" />
                      <span className="relative inline-flex size-2 rounded-full bg-brand-cyan" />
                    </span>
                  )}
                </Button>
              }
            />
          }
        />
        <TooltipContent side="bottom" sideOffset={6}>
          Notifications
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        side="bottom"
        sideOffset={6}
        className="w-80 sm:w-96 p-0 border border-border shadow-lg rounded-lg overflow-hidden bg-popover"
      >
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 bg-muted/30">
          <Bell className="size-4 text-brand-cyan" aria-hidden="true" />
          <span className="text-sm font-semibold text-foreground">
            Notifications
          </span>
          {hasItems && (
            <span className="inline-flex items-center gap-1 rounded-full border border-brand-cyan/30 bg-brand-cyan/10 px-2 py-0.5 text-[10px] font-medium text-brand-cyan">
              {items.length} pending
            </span>
          )}
        </div>

        {hasItems ? (
          <ul className="max-h-96 overflow-y-auto py-1">
            {items.map((item) => {
              const meta = KIND_META[item.kind];
              const Icon = meta.icon;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href as Route}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-muted/50"
                  >
                    <Icon
                      className={`mt-0.5 size-4 shrink-0 ${meta.className}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {item.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {item.detail}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <CheckCircle2
              className="size-5 text-brand-cyan"
              aria-hidden="true"
            />
            <h4 className="mt-2 text-sm font-semibold text-foreground">
              All clear
            </h4>
            <p className="mt-1 max-w-70 text-xs text-muted-foreground leading-relaxed">
              No permits expiring within 14 days and no drawings awaiting your
              review.
            </p>
          </div>
        )}

        <div className="border-t border-border p-3">
          <PushToggle />
        </div>
      </PopoverContent>
    </Popover>
  );
}
