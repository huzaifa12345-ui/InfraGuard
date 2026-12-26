import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { PageTransition } from "@/components/common/MotionPrimitives";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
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

export function WorkerNotificationsPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<CitizenNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      setItems(await fetchMyNotifications(false));
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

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
      await markAllNotificationsRead();
      pushToast({ title: "All notifications marked read", tone: "success" });
      await load();
    } catch (err) {
      pushToast({ title: "Error", description: extractApiErrorMessage(err), tone: "error" });
    }
  };

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy">Field Notifications</h1>
          <p className="text-sm text-muted-foreground">
            New task assignments, correction requests, and admin verification results.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void handleMarkAll()}>
          <CheckCheck className="h-4 w-4" aria-hidden="true" />
          Mark All Read
        </Button>
      </div>

      {error && <ErrorState title="Could not load notifications" message={error} onRetry={() => void load()} />}

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title="No notifications yet"
          description="Assignment alerts and verification notices appear here."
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
                <Button variant="outline" size="sm" onClick={() => void handleMarkRead(note.id)}>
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
