import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { NotificationItem } from '../shared/types.ts';
import { EmptyState } from './ui/Primitives.tsx';

interface NotificationsViewProps {
  onOpenGroup: (groupId: number) => void;
  onUpdatedCount: (unread: number) => void;
}

export function NotificationsView({ onOpenGroup, onUpdatedCount }: NotificationsViewProps) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getNotifications();
      setItems(res.notifications);
      onUpdatedCount(res.notifications.filter((n) => !n.readStatus).length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markOneRead = async (id: number) => {
    await api.markNotificationRead(id);
    setItems((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, readStatus: true } : n));
      onUpdatedCount(next.filter((n) => !n.readStatus).length);
      return next;
    });
  };

  const markAllRead = async () => {
    await api.markAllNotificationsRead();
    setItems((prev) => prev.map((n) => ({ ...n, readStatus: true })));
    onUpdatedCount(0);
  };

  const visible = filter === 'unread' ? items.filter((n) => !n.readStatus) : items;
  const unreadCount = items.filter((n) => !n.readStatus).length;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#12102B] sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-[#5D5878]">
            {unreadCount} unread {unreadCount === 1 ? 'update' : 'updates'} across your savings goals.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#12102B]/12 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                filter === 'all' ? 'bg-[#12102B] text-[#FFF8F0]' : 'text-[#5D5878]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                filter === 'unread' ? 'bg-[#12102B] text-[#FFF8F0]' : 'text-[#5D5878]'
              }`}
            >
              Unread
            </button>
          </div>

          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllRead}
              className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Mark all read</span>
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#FF5D5D]/35 bg-[#FF5D5D]/8 px-4 py-3 text-sm font-medium text-[#991B1B]"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="py-10 text-center text-sm text-[#5D5878]">Loading notifications...</p>
      ) : visible.length === 0 ? (
        <EmptyState
          title="All caught up"
          description={
            filter === 'unread'
              ? 'You have no unread notifications right now.'
              : 'Updates appear here when friends join, add deposits, or reach milestones.'
          }
        />
      ) : (
        <ul className="penny-card divide-y divide-[#12102B]/8 overflow-hidden bg-white">
          {visible.map((n) => (
            <li
              key={n.id}
              className={`flex flex-wrap items-start justify-between gap-4 px-5 py-4 transition-colors ${
                n.readStatus ? 'bg-white' : 'bg-[#FFF5F9]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span
                  className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    n.readStatus
                      ? 'bg-[#F4EFE8] text-[#5D5878]'
                      : 'bg-[#FF7AAE] text-[#12102B]'
                  }`}
                >
                  <Bell className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-sm ${
                      n.readStatus ? 'text-[#5D5878]' : 'font-semibold text-[#12102B]'
                    }`}
                  >
                    {n.message}
                  </p>
                  <p className="mt-1 text-xs font-money text-[#5D5878] tabular-nums">
                    {n.type.replace('_', ' ')} · {n.createdAt.slice(0, 16).replace('T', ' ')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {n.groupId ? (
                  <button
                    type="button"
                    onClick={() => onOpenGroup(n.groupId!)}
                    className="rounded-lg border border-[#12102B]/12 bg-white px-2.5 py-1 text-xs font-semibold text-[#12102B] hover:border-[#FF7AAE] hover:text-[#B42F68] whitespace-nowrap transition-colors"
                  >
                    Open room
                  </button>
                ) : null}
                {!n.readStatus ? (
                  <button
                    type="button"
                    onClick={() => markOneRead(n.id)}
                    className="text-xs font-semibold text-[#5D5878] hover:text-[#12102B] whitespace-nowrap"
                  >
                    Mark read
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
