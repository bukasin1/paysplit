'use client';

import { internalLink } from '@/lib/routes';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import type { Notification } from '@/lib/types';
import { EmptyState } from './ui';

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<{ items: Notification[]; unread: number }>('/notifications'),
    refetchInterval: 30_000,
  });
  const markRead = useMutation({
    mutationFn: (id?: string) => api(id ? `/notifications/${id}/read` : '/notifications/read-all', { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const unread = data?.unread ?? 0;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-10 items-center justify-center rounded-xl border border-[#e4e4e4] text-[#171918] hover:bg-gray-50"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-danger text-[10px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-4 top-18 z-40 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <p className="font-semibold text-gray-900">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                className="text-xs text-brand-500 hover:underline"
                onClick={() => markRead.mutate(undefined)}
              >
                Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {!data?.items.length ? (
              <EmptyState
                title="You're all caught up"
                body="Salary arrivals, splits and transfers will show up here."
              />
            ) : (
              data.items.map((n) => {
                const body = (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <p className={clsx('text-sm', n.readAt ? 'text-gray-700' : 'font-semibold text-gray-900')}>
                        {n.title}
                      </p>
                      {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-500" />}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">{n.body}</p>
                    <p className="mt-1 text-[11px] text-gray-400">{timeAgo(n.createdAt)}</p>
                  </>
                );
                const onClick = () => {
                  if (!n.readAt) markRead.mutate(n.id);
                  if (n.link) setOpen(false);
                };
                const className = 'block w-full border-b border-gray-50 px-4 py-3 text-left hover:bg-gray-50';
                const href = internalLink(n.link);
                return href ? (
                  <Link key={n.id} href={href} onClick={onClick} className={className}>
                    {body}
                  </Link>
                ) : (
                  <button key={n.id} type="button" onClick={onClick} className={className}>
                    {body}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
