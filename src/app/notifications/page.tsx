import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "./actions";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const userId = await currentUserId();
  if (!userId) redirect("/connexion?next=/notifications");

  const notifications = await getStore().listNotifications(userId, 50);
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">Activité</div>
            <h1 className="mt-1 text-2xl font-semibold">
              Notifications {unreadCount > 0 ? `(${unreadCount} non lues)` : ""}
            </h1>
          </div>
          {unreadCount > 0 && (
            <form action={markAllNotificationsReadAction}>
              <button type="submit" className="btn px-3 py-1.5 text-xs">
                Tout marquer comme lu
              </button>
            </form>
          )}
        </div>

        <div className="card mt-6 divide-y divide-trait">
          {notifications.length === 0 ? (
            <p className="p-6 text-sm text-encre-muted">
              Aucune notification pour le moment.
            </p>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-3 p-4 ${
                  n.readAt ? "opacity-75" : "bg-creme-100/70"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {!n.readAt && (
                      <span className="inline-block h-2 w-2 rounded-full bg-verifie" />
                    )}
                    {n.linkUrl ? (
                      <Link
                        href={n.linkUrl}
                        className="text-sm font-medium hover:underline"
                      >
                        {n.title}
                      </Link>
                    ) : (
                      <span className="text-sm font-medium">{n.title}</span>
                    )}
                  </div>
                  {n.body && (
                    <p className="mt-1 text-xs text-encre-soft">{n.body}</p>
                  )}
                  <div className="mt-1 text-[11px] text-encre-muted">
                    {new Date(n.createdAt).toLocaleString("fr-FR")}
                  </div>
                </div>
                {!n.readAt && (
                  <form action={markNotificationReadAction}>
                    <input type="hidden" name="id" value={n.id} />
                    <button type="submit" className="btn px-2.5 py-1 text-xs">
                      Lu
                    </button>
                  </form>
                )}
              </div>
            ))
          )}
        </div>
      </main>
    </>
  );
}
