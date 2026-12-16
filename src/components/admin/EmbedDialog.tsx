import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { embedFor, type Embed } from "@/lib/embeds";
import { linkPreview } from "@/lib/media-links.functions";
import { EmbedView, LinkCardView } from "@/components/site/EmbedView";

export type CardData = { href: string; title: string; site: string; image: string; description: string };
export type EmbedResult = { type: "frame"; src: string; provider: string; ratio: string } | ({ type: "card" } & CardData);

/** Paste any link: players are embedded, other pages (newspapers, blogs…) become a link card. */
export function EmbedDialog({ open, onOpenChange, onInsert }: { open: boolean; onOpenChange: (o: boolean) => void; onInsert: (r: EmbedResult) => void }) {
  const preview = useServerFn(linkPreview);
  const [url, setUrl] = useState("");
  const [embed, setEmbed] = useState<Embed | null>(null);
  const [card, setCard] = useState<CardData | null>(null);
  const [busy, setBusy] = useState(false);
  const current = useRef("");
  useEffect(() => { if (open) { setUrl(""); setEmbed(null); setCard(null); } }, [open]);

  async function check(e?: React.FormEvent) {
    e?.preventDefault();
    const asked = url.trim();
    const em = embedFor(asked);
    if (!em) return toast.error("Please paste a full web address (https://…).");
    setEmbed(em);
    if (em.kind === "iframe") return setCard(null);
    setBusy(true);
    const base: CardData = { href: em.src, title: "", site: em.provider, image: "", description: "" };
    try {
      const p = await preview({ data: { url: em.src } });
      if (current.current === asked) setCard({ href: p.url, title: p.title, site: p.site, image: p.image, description: p.description });
    } catch (err) {
      if (current.current !== asked) return;
      toast.message((err as Error).message);
      setCard(base);
    } finally { setBusy(false); }
  }

  // Preview as soon as a full link is pasted; discard results for a link that has since been edited.
  useEffect(() => {
    current.current = url.trim();
    setEmbed(null); setCard(null);
    if (!/^https?:\/\/[^\s/]+\.[^\s]+/i.test(url.trim())) return;
    const t = setTimeout(() => { void check(); }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  function insert() {
    if (embed?.kind === "iframe") onInsert({ type: "frame", src: embed.src, provider: embed.provider, ratio: embed.ratio });
    else if (card) onInsert({ type: "card", ...card, title: card.title || card.href });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Embed a video, podcast, post or article</DialogTitle>
          <DialogDescription>
            Paste a link from YouTube, Vimeo, Facebook, Instagram, TikTok, LinkedIn, Spotify, SoundCloud, Google Docs/Slides/Drive — they play right on the page.
            Links to newspapers, TV/radio websites, blogs and X/Twitter posts are shown as a card with the headline and picture.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={check} className="flex gap-2">
          <Input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
          <Button type="submit" variant="outline" disabled={busy || !url.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Preview"}</Button>
        </form>
        {embed?.kind === "iframe" && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{embed.provider} — this is how it will look:</p>
            <EmbedView embed={embed} />
          </div>
        )}
        {card && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Shown as a link card. Check the details (they were read from the page):</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><Label>Headline</Label><Input value={card.title} onChange={(e) => setCard({ ...card, title: e.target.value })} /></div>
              <div><Label>Newspaper / website</Label><Input value={card.site} onChange={(e) => setCard({ ...card, site: e.target.value })} /></div>
              <div><Label>Picture link (optional)</Label><Input value={card.image} onChange={(e) => setCard({ ...card, image: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Short summary (optional)</Label><Textarea rows={2} value={card.description} onChange={(e) => setCard({ ...card, description: e.target.value })} /></div>
            </div>
            <LinkCardView {...card} />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={insert} disabled={!(embed?.kind === "iframe" || card)} className="bg-accent text-accent-foreground">Insert</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
