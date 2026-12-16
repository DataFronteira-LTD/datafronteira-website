import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ExternalLink, History, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "@/components/admin/RichTextEditor";
import { MediaLink } from "@/components/site/EmbedView";
import { ImageField } from "@/components/admin/MediaPicker";
import { adminGet, adminSave, listPostRevisions } from "@/lib/admin.functions";
import { requestChanges, requestReview } from "@/lib/insights.functions";
import { slugify } from "@/lib/slug";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/admin/posts/$id")({ component: PostEditor });

type Post = { id?: string; title: string; slug: string; excerpt: string; content: string; cover_image: string; tags: string[]; category: string; author_name: string; published: boolean; published_at: string | null; media_url: string };
const EMPTY: Post = { title: "", slug: "", excerpt: "", content: "", cover_image: "", tags: [], category: "", author_name: "", published: false, published_at: null, media_url: "" };

function toLocal(v: string | null) {
  if (!v) return "";
  const d = new Date(v);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function PostEditor() {
  const { id } = Route.useParams();
  const isNew = id === "new";
  const get = useServerFn(adminGet);
  const save = useServerFn(adminSave);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { isEditor, user } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ["admin-post", id], queryFn: () => get({ data: { table: "blog_posts", id } }), enabled: !isNew });
  const [post, setPost] = useState<Post>({ ...EMPTY });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const loaded = useRef(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const revisions = useServerFn(listPostRevisions);
  const { data: revs, isLoading: revsLoading } = useQuery({ queryKey: ["post-revisions", post.id], queryFn: () => revisions({ data: { id: post.id! } }), enabled: historyOpen && !!post.id });
  const [reviewAt, setReviewAt] = useState<string | null>(null);
  const [changesOpen, setChangesOpen] = useState(false);
  const [note, setNote] = useState("");
  const askReview = useServerFn(requestReview);
  const sendBack = useServerFn(requestChanges);
  const scheduled = !!post.published_at && new Date(post.published_at).getTime() > Date.now();

  useEffect(() => {
    if (isNew && !loaded.current) {
      loaded.current = true;
      setPost({ ...EMPTY, author_name: user?.display_name ?? "" });
    }
    if (data && !loaded.current) {
      loaded.current = true;
      const d = data as Record<string, unknown>;
      setPost({
        id: String(d.id), title: String(d.title ?? ""), slug: String(d.slug ?? ""), excerpt: String(d.excerpt ?? ""), content: String(d.content ?? ""),
        cover_image: String(d.cover_image ?? ""), tags: (d.tags as string[]) ?? [], category: String(d.category ?? ""), author_name: String(d.author_name ?? ""), published: Boolean(d.published),
        published_at: (d.published_at as string) ?? null, media_url: String(d.media_url ?? ""),
      });
      setReviewAt((d.review_requested_at as string) ?? null);
    }
  }, [data, isNew, user]);

  useBlocker({ shouldBlockFn: () => dirty && !confirm("You have unsaved changes. Leave without saving?"), enableBeforeUnload: () => dirty });
  const set = (p: Partial<Post>) => { setPost((x) => ({ ...x, ...p })); setDirty(true); };

  async function submit(publish: boolean) {
    if (!post.title.trim()) return toast.error("Please add a title.");
    setBusy(true);
    try {
      const res = await save({ data: { table: "blog_posts", row: { ...post, published: publish, slug: post.slug || slugify(post.title) } } });
      setDirty(false);
      setPost((p) => ({ ...p, published: publish, id: res.id }));
      if (publish) setReviewAt(null);
      qc.invalidateQueries({ queryKey: ["admin", "blog_posts"] });
      qc.invalidateQueries({ queryKey: ["admin-post", res.id] });
      toast.success(publish ? (scheduled ? `Scheduled — it will appear on ${new Date(post.published_at!).toLocaleString()}.` : "Published!") : "Draft saved.");
      qc.invalidateQueries({ queryKey: ["post-revisions", res.id] });
      if (isNew) navigate({ to: "/admin/posts/$id", params: { id: res.id }, replace: true });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!isNew && isLoading) return <div className="flex h-64 items-center justify-center text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading…</div>;

  return (
    <div className="p-4 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm"><Link to="/admin/posts"><ArrowLeft className="mr-1 h-4 w-4" /> All posts</Link></Button>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{post.published ? (scheduled ? `Scheduled for ${new Date(post.published_at!).toLocaleString()}` : "Published") : "Draft"}{dirty ? " · unsaved changes" : ""}</span>
          {post.id && <Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)}><History className="mr-1 h-4 w-4" /> History</Button>}
          {post.id && <Button asChild variant="outline" size="sm"><a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-4 w-4" /> {post.published ? "View" : "Preview"}</a></Button>}
          {post.published ? (
            <>
              {isEditor && <Button variant="outline" size="sm" disabled={busy} onClick={() => submit(false)}>Unpublish</Button>}
              <Button size="sm" disabled={busy} onClick={() => submit(true)} className="bg-accent text-accent-foreground">{busy ? "Saving…" : "Update"}</Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => submit(false)}>Save draft</Button>
              {isEditor ? <Button size="sm" disabled={busy} onClick={() => submit(true)} className="bg-accent text-accent-foreground">{scheduled ? "Schedule" : "Publish"}</Button>
                : reviewAt ? <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900">Waiting for review</span>
                : <Button size="sm" disabled={busy} className="bg-accent text-accent-foreground" onClick={async () => {
                    if (!post.title.trim()) return toast.error("Please add a title.");
                    setBusy(true);
                    try {
                      const res = await save({ data: { table: "blog_posts", row: { ...post, published: false, slug: post.slug || slugify(post.title) } } });
                      setDirty(false);
                      setPost((p) => ({ ...p, id: res.id }));
                      const r = await askReview({ data: { id: res.id } });
                      setReviewAt(new Date().toISOString());
                      toast.success(`Sent for review — ${r.notified} editor${r.notified === 1 ? "" : "s"} notified by email.`);
                      if (isNew) navigate({ to: "/admin/posts/$id", params: { id: res.id }, replace: true });
                    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
                  }}>Submit for review</Button>}
            </>
          )}
        </div>
      </div>

      {isEditor && reviewAt && !post.published && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <span><strong>{post.author_name || "The author"}</strong> asked for this post to be reviewed ({new Date(reviewAt).toLocaleString()}). Edit it if needed, then Publish — or send it back with a note.</span>
          <Button size="sm" variant="outline" onClick={() => setChangesOpen(true)}>Request changes</Button>
        </div>
      )}
      <Dialog open={changesOpen} onOpenChange={setChangesOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Request changes</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">The author gets this note by email and the post goes back to their drafts.</p>
          <Textarea rows={5} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should be changed?" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setChangesOpen(false)}>Cancel</Button>
            <Button disabled={!note.trim()} onClick={async () => {
              try {
                const r = await sendBack({ data: { id: post.id!, note } });
                setReviewAt(null); setNote(""); setChangesOpen(false);
                toast.success(r.emailed ? "Sent back to the author." : "Marked as not ready (the author has no active account to email).");
              } catch (e) { toast.error((e as Error).message); }
            }}>Send to author</Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Input value={post.title} onChange={(e) => { set({ title: e.target.value }); if (!slugTouched) setPost((p) => ({ ...p, title: e.target.value, slug: slugify(e.target.value) })); }} placeholder="Add title" className="h-auto border-0 bg-transparent px-0 text-3xl font-bold shadow-none focus-visible:ring-0 md:text-4xl" />
          <RichTextEditor value={post.content} onChange={(v) => set({ content: v })} minHeight={420} placeholder="Write your post… Use the toolbar for headings, links, images and videos." />
        </div>
        <aside className="space-y-5">
          <div className="space-y-3 rounded-2xl border bg-card p-4">
            <Label>Cover image</Label>
            <ImageField value={post.cover_image} onChange={(v) => set({ cover_image: v })} />
            <Label>Featured video, podcast or news link (optional)</Label>
            <Input value={post.media_url} onChange={(e) => set({ media_url: e.target.value })} placeholder="https://youtube.com/… or a newspaper article" />
            <p className="text-xs text-muted-foreground">Shown under the cover image. To put videos or article cards inside the text, use the ▶ button in the editor toolbar.</p>
            {/^https?:\/\//.test(post.media_url) && <MediaLink url={post.media_url} title={post.title} />}
          </div>
          <div className="space-y-3 rounded-2xl border bg-card p-4">
            <div><Label>Summary (shown on cards & Google)</Label><Textarea rows={3} value={post.excerpt} onChange={(e) => set({ excerpt: e.target.value })} /></div>
            <div><Label>Category</Label><Input value={post.category} onChange={(e) => set({ category: e.target.value })} placeholder="Data Analytics" list="post-categories" /><datalist id="post-categories">{["Data Analytics", "Data Management", "Data Strategy", "Reporting & Visualization", "Data Security", "Training", "Healthcare", "Finance", "Retail", "Manufacturing"].map((c) => <option key={c} value={c} />)}</datalist><p className="mt-1 text-xs text-muted-foreground">Used for the filter buttons on the blog page.</p></div>
            <div><Label>Tags</Label><Input value={post.tags.join(", ")} onChange={(e) => set({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} placeholder="analytics, dashboards" /></div>
            <div><Label>Author</Label><Input value={post.author_name} onChange={(e) => set({ author_name: e.target.value })} /></div>
            <div><Label>Publish date</Label><Input type="datetime-local" value={toLocal(post.published_at)} onChange={(e) => set({ published_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /><p className="mt-1 text-xs text-muted-foreground">Pick a future date and click Schedule to publish it automatically then. Leave empty to publish now.</p></div>
            <div>
              <Label>Web address</Label>
              <div className="flex items-center rounded-md border bg-muted/40 pl-2 text-xs text-muted-foreground">/blog/<Input className="h-8 border-0 bg-transparent pl-0.5 text-xs shadow-none focus-visible:ring-0" value={post.slug} onChange={(e) => { set({ slug: e.target.value }); setSlugTouched(true); }} /></div>
            </div>
          </div>
        </aside>
      </div>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>Earlier versions</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">A copy is kept each time the post is saved (the last 30). Restoring loads it into the editor — click Save or Update to keep it.</p>
          <div className="divide-y rounded-xl border">
            {revsLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
            {!revsLoading && !revs?.length && <p className="p-4 text-sm text-muted-foreground">No earlier versions yet. They appear after the post has been saved more than once.</p>}
            {revs?.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.post.title}</p>
                  <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()} · {r.by} · {r.post.published ? "published" : "draft"} · {r.post.content.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length} words</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => {
                  setPost((p) => ({ ...p, ...r.post, id: p.id }));
                  setDirty(true);
                  setHistoryOpen(false);
                  toast.info("Older version loaded — save to keep it.");
                }}>Restore</Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
