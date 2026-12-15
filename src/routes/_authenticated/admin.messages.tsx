import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Mail, MailOpen, Reply, Trash2 } from "lucide-react";
import { AdminPage } from "@/components/admin/AdminSidebar";
import { Button } from "@/components/ui/button";
import { deleteMessage, listMessages, markMessage } from "@/lib/admin.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/messages")({ component: Messages });

function Messages() {
  const list = useServerFn(listMessages);
  const mark = useServerFn(markMessage);
  const del = useServerFn(deleteMessage);
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ["messages"], queryFn: () => list() });
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["messages"] }); qc.invalidateQueries({ queryKey: ["admin-stats"] }); };

  async function toggle(m: Record<string, unknown>) {
    const id = String(m.id);
    setOpen(open === id ? null : id);
    if (!m.is_read) { await mark({ data: { id, read: true } }); refresh(); }
  }

  return (
    <AdminPage title="Messages" description="Sent through the contact form and the home-page call-back form.">
      <div className="divide-y rounded-2xl border bg-card">
        {isLoading && <p className="p-6 text-muted-foreground">Loading…</p>}
        {!isLoading && !data?.length && <p className="p-6 text-muted-foreground">No messages yet.</p>}
        {data?.map((m) => {
          const id = String(m.id);
          return (
            <div key={id} className={m.is_read ? "" : "bg-accent/5"}>
              <button onClick={() => toggle(m)} className="flex w-full items-center gap-3 p-4 text-left">
                {m.is_read ? <MailOpen className="h-4 w-4 shrink-0 text-muted-foreground" /> : <Mail className="h-4 w-4 shrink-0 text-accent" />}
                <div className="min-w-0 flex-1">
                  <p className={`truncate ${m.is_read ? "" : "font-semibold"}`}>{String(m.name)} <span className="font-normal text-muted-foreground">&lt;{String(m.email)}&gt;</span></p>
                  <p className="truncate text-sm text-muted-foreground">{String(m.subject ?? "(no subject)")} — {String(m.message).slice(0, 120)}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{new Date(String(m.created_at)).toLocaleString()}</span>
              </button>
              {open === id && (
                <div className="border-t bg-background px-4 pb-4 pt-3 md:pl-11">
                  <p className="whitespace-pre-wrap text-sm">{String(m.message)}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button asChild size="sm" className="bg-primary text-primary-foreground"><a href={`mailto:${String(m.email)}?subject=${encodeURIComponent("Re: " + String(m.subject ?? "Your message"))}`}><Reply className="mr-1 h-4 w-4" /> Reply by email</a></Button>
                    <Button size="sm" variant="outline" onClick={async () => { await mark({ data: { id, read: false } }); refresh(); }}>Mark as unread</Button>
                    {isAdmin && <Button size="sm" variant="outline" onClick={async () => { if (!confirm("Delete this message?")) return; await del({ data: { id } }); refresh(); toast.success("Deleted"); }}><Trash2 className="mr-1 h-4 w-4" /> Delete</Button>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </AdminPage>
  );
}
