import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Youtube from "@tiptap/extension-youtube";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useState } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Code2, Heading2, Heading3, ImageIcon, Italic, Link2, List, ListOrdered,
  Minus, Quote, Redo2, Strikethrough, Underline as UnderlineIcon, Undo2, Unlink, Youtube as YoutubeIcon, Pilcrow,
} from "lucide-react";
import { MediaPickerDialog } from "./MediaPicker";
import { EmbedFrame, LinkCard } from "./embed-nodes";
import { EmbedDialog } from "./EmbedDialog";

function Btn({ on, active, title, children, disabled }: { on: () => void; active?: boolean; title: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={on}
      className={`rounded p-1.5 transition hover:bg-muted disabled:opacity-30 ${active ? "bg-primary text-primary-foreground hover:bg-primary" : "text-foreground/80"}`}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor, onImage, onEmbed }: { editor: Editor; onImage: () => void; onEmbed: () => void }) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    editor.on("transaction", f);
    return () => { editor.off("transaction", f); };
  }, [editor]);
  const c = () => editor.chain().focus();
  function setLink() {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link address (https://… or /page):", prev ?? "https://");
    if (url === null) return;
    if (url === "") return c().extendMarkRange("link").unsetLink().run();
    c().extendMarkRange("link").setLink({ href: url }).run();
  }
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b bg-card p-1.5">
      <Btn title="Paragraph" on={() => c().setParagraph().run()} active={editor.isActive("paragraph")}><Pilcrow className="h-4 w-4" /></Btn>
      <Btn title="Heading" on={() => c().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })}><Heading2 className="h-4 w-4" /></Btn>
      <Btn title="Sub-heading" on={() => c().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })}><Heading3 className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn title="Bold" on={() => c().toggleBold().run()} active={editor.isActive("bold")}><Bold className="h-4 w-4" /></Btn>
      <Btn title="Italic" on={() => c().toggleItalic().run()} active={editor.isActive("italic")}><Italic className="h-4 w-4" /></Btn>
      <Btn title="Underline" on={() => c().toggleUnderline().run()} active={editor.isActive("underline")}><UnderlineIcon className="h-4 w-4" /></Btn>
      <Btn title="Strikethrough" on={() => c().toggleStrike().run()} active={editor.isActive("strike")}><Strikethrough className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn title="Bullet list" on={() => c().toggleBulletList().run()} active={editor.isActive("bulletList")}><List className="h-4 w-4" /></Btn>
      <Btn title="Numbered list" on={() => c().toggleOrderedList().run()} active={editor.isActive("orderedList")}><ListOrdered className="h-4 w-4" /></Btn>
      <Btn title="Quote" on={() => c().toggleBlockquote().run()} active={editor.isActive("blockquote")}><Quote className="h-4 w-4" /></Btn>
      <Btn title="Code" on={() => c().toggleCodeBlock().run()} active={editor.isActive("codeBlock")}><Code2 className="h-4 w-4" /></Btn>
      <Btn title="Divider line" on={() => c().setHorizontalRule().run()}><Minus className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn title="Align left" on={() => c().setTextAlign("left").run()} active={editor.isActive({ textAlign: "left" })}><AlignLeft className="h-4 w-4" /></Btn>
      <Btn title="Align centre" on={() => c().setTextAlign("center").run()} active={editor.isActive({ textAlign: "center" })}><AlignCenter className="h-4 w-4" /></Btn>
      <Btn title="Align right" on={() => c().setTextAlign("right").run()} active={editor.isActive({ textAlign: "right" })}><AlignRight className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn title="Add / edit link" on={setLink} active={editor.isActive("link")}><Link2 className="h-4 w-4" /></Btn>
      <Btn title="Remove link" on={() => c().unsetLink().run()} disabled={!editor.isActive("link")}><Unlink className="h-4 w-4" /></Btn>
      <Btn title="Insert image" on={onImage}><ImageIcon className="h-4 w-4" /></Btn>
      <Btn title="Embed a video, podcast, social post or news article" on={onEmbed}><YoutubeIcon className="h-4 w-4" /></Btn>
      <span className="mx-1 h-5 w-px bg-border" />
      <Btn title="Undo" on={() => c().undo().run()} disabled={!editor.can().undo()}><Undo2 className="h-4 w-4" /></Btn>
      <Btn title="Redo" on={() => c().redo().run()} disabled={!editor.can().redo()}><Redo2 className="h-4 w-4" /></Btn>
    </div>
  );
}

export function RichTextEditor({ value, onChange, placeholder = "Start writing…", minHeight = 160 }: { value: string; onChange: (html: string) => void; placeholder?: string; minHeight?: number }) {
  const [picking, setPicking] = useState(false);
  const [embedding, setEmbedding] = useState(false);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: false }),
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
      Youtube.configure({ nocookie: true, width: 640, height: 360 }),
      EmbedFrame,
      LinkCard,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder }),
    ],
    content: value || "",
    editorProps: { attributes: { class: "rich-text max-w-none px-4 py-3 focus:outline-none", style: `min-height:${minHeight}px` } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });

  // Sync external changes (e.g. restoring a revision) without clobbering the cursor while typing.
  useEffect(() => {
    if (editor && !editor.isFocused && value !== editor.getHTML()) editor.commands.setContent(value || "", { emitUpdate: false });
  }, [value, editor]);

  return (
    <div className="overflow-hidden rounded-lg border bg-background focus-within:ring-2 focus-within:ring-ring/30">
      {editor && <Toolbar editor={editor} onImage={() => setPicking(true)} onEmbed={() => setEmbedding(true)} />}
      <EmbedDialog open={embedding} onOpenChange={setEmbedding} onInsert={(r) => {
        if (!editor) return;
        if (r.type === "frame") editor.chain().focus().insertContent({ type: "embedFrame", attrs: { src: r.src, provider: r.provider, ratio: r.ratio } }).run();
        else editor.chain().focus().insertContent({ type: "linkCard", attrs: { href: r.href, title: r.title, site: r.site, image: r.image, description: r.description } }).run();
      }} />
      <EditorContent editor={editor} />
      <MediaPickerDialog open={picking} onOpenChange={setPicking} kind="image" onPick={(m) => editor?.chain().focus().setImage({ src: m.url, alt: m.alt ?? "" }).run()} />
    </div>
  );
}
