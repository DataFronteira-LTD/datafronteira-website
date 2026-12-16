// Link previews (for the editor) and the public "In the news" list.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rateLimit, requireUser } from "@/server/auth.server";
import { fetchLinkPreview } from "@/server/link-preview.server";
import { pressLinks } from "@/server/public-lists.server";

export const linkPreview = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ url: z.string().trim().url().max(1000) }).parse(input))
  .handler(async ({ data }) => {
    const me = await requireUser("author");
    await rateLimit([{ key: `preview:${me.id}`, max: 60, minutes: 15 }], "Too many link previews — please wait a few minutes.");
    try {
      return await fetchLinkPreview(data.url);
    } catch (e) {
      const msg = (e as Error).message;
      throw new Error(/answered|isn't a web page|can't be previewed|Only web links/.test(msg) ? msg : "Couldn't read that page (it may block previews). Fill in the details by hand.");
    }
  });

export type PressLink = { id: string; title: string; outlet: string | null; url: string; published_on: string | null; excerpt: string | null; image: string | null };

export const listPressLinks = createServerFn({ method: "GET" }).handler(() => pressLinks());
