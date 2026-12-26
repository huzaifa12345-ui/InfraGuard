import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  useToast,
} from "@/components/ui";
import { extractApiErrorMessage } from "@/services/apiClient";
import {
  fetchMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type CitizenNotification,
} from "@/services/citizenService";

export function CitizenNotificationsPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<CitizenNotification[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchMyNotifications(unreadOnly);
      setItems(data);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, [unreadOnly]);

  const handleMarkRead = async (id: number) => {
    try {
      const updated = await markNotificationRead(id);
      setItems((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch (err) {
      pushToast({ title: "Error", description: extractApiErrorMessage(err), tone: "error" });
    }
  };

  const handleMarkAll = async () => {
    try {
      const count = await markAllNotificationsRead();
      pushToast({
        title: "All notifications marked read",
        description: `${count} notification(s) updated.`,
        tone: "success",
      });
      await loadNotifications();
    } catch (err) {
      pushToast({ title: "Error", description: extractApiErrorMessage(err), tone: "error" });
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Real-time updates whenever your reported issues are reviewed, assigned, repaired, or verified."
        breadcrumbs={[
          { label: "Home", to: "/" },
          { label: "Citizen", to: "/citizen" },
          { label: "Notifications" },
        ]}
        actions={
          <>
            <Button
              variant={unreadOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setUnreadOnly((prev) => !prev)}
            >
              {unreadOnly ? "Showing Unread" : "Filter Unread"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleMarkAll()}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read
            </Button>
          </>
        }
      />

      {error && (
        <ErrorState
          title="Could not load notifications"
          message={error}
          onRetry={() => void loadNotifications()}
        />
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title="No notifications"
          description={
            unreadOnly
              ? "You are all caught up — there are no unread notifications."
              : "Notifications will appear here as your complaints progress."
          }
        />
      ) : (
        <ul className="space-y-3">
          {items.map((note) => (
            <li
              key={note.id}
              className={`flex flex-col gap-3 rounded-lg border p-4 shadow-civic sm:flex-row sm:items-center sm:justify-between ${
                note.is_read ? "bg-card" : "border-primary/35 bg-teal-soft/40"
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-navy">{note.title}</span>
                  {!note.is_read && <Badge variant="success">New</Badge>}
                </div>
                <p className="text-sm text-charcoal">{note.message}</p>
                <p className="text-xs text-muted-foreground">
                  {note.created_at ? new Date(note.created_at).toLocaleString() : ""}
                </p>
              </div>
              {!note.is_read && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleMarkRead(note.id)}
                  className="shrink-0"
                >
                  Mark Read
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </PageTransition>
  );
}
