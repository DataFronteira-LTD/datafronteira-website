import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { SiteShell } from "@/components/site/SiteShell";
import { BlockRenderer } from "@/blocks/render";
import { getBlockData, type BlockData } from "@/lib/content.functions";
import type { Block } from "@/blocks/schema";

// Rendered inside an <iframe> by the page editor. Receives unsaved blocks via postMessage
// so the preview is a real, responsive copy of the website.
export const Route = createFileRoute("/_authenticated/preview-frame")({
  head: () => ({ meta: [{ title: "Preview" }, { name: "robots", content: "noindex" }] }),
  component: PreviewFrame,
});

function PreviewFrame() {
  const fetchData = useServerFn(getBlockData);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [data, setData] = useState<BlockData>({});
  const dataKey = useRef("");

  useEffect(() => {
    function onMsg(e: MessageEvent) {
      if (e.origin !== window.location.origin) return;
      const msg = e.data as { type: string; blocks?: Block[]; selected?: string | null; scrollTo?: string };
      if (msg.type === "blocks" && msg.blocks) setBlocks(msg.blocks);
      if (msg.type === "select") {
        setSelected(msg.selected ?? null);
        if (msg.selected) document.getElementById(`preview-${msg.selected}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    window.addEventListener("message", onMsg);
    window.parent.postMessage({ type: "ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  // Re-fetch live data (posts, events, documents…) only when the dynamic sections change.
  useEffect(() => {
    const dynamic = blocks.filter((b) => ["latestPosts", "eventsBlock", "partnersStrip", "teamGrid", "documentsList"].includes(b.type) && !b.hidden);
    const key = JSON.stringify(dynamic.map((b) => [b.type, b.props.count, b.props.category, b.props.limit]));
    if (key === dataKey.current) return;
    dataKey.current = key;
    const t = setTimeout(() => {
      fetchData({ data: { blocks: dynamic } }).then(setData).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [blocks, fetchData]);

  return (
    <div className="no-reveal pointer-events-auto">
      <SiteShell>
        {blocks.filter((b) => !b.hidden).length === 0 && (
          <div className="container-narrow py-32 text-center text-muted-foreground">This page is empty. Click <strong>Add section</strong> on the left to start.</div>
        )}
        <BlockRenderer
          blocks={blocks}
          data={data}
          preview
          selectedId={selected}
          onSelect={(id) => {
            setSelected(id);
            window.parent.postMessage({ type: "selected", id }, window.location.origin);
          }}
        />
      </SiteShell>
    </div>
  );
}
