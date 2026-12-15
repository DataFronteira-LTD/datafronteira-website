import { exec, one } from "./db.server";
import { deleteUploadByUrl } from "./uploads.server";

/** Permanently removes a row and any uploaded file that only it was using. */
export async function purgeRow(table: string, fileCols: readonly string[] | undefined, id: string) {
  if (fileCols?.length) {
    const row = await one<Record<string, string>>(`SELECT ${fileCols.join(", ")} FROM ${table} WHERE id = ?`, [id]);
    // Only remove the file if no media-library entry still points at it.
    for (const c of fileCols) {
      const url = row?.[c];
      if (url && !(await one("SELECT id FROM media WHERE file_url = ?", [url]))) deleteUploadByUrl(url);
    }
  }
  await exec(`DELETE FROM ${table} WHERE id = ?`, [id]);
  if (table === "blog_posts") await exec("DELETE FROM revisions WHERE entity = 'post' AND entity_id = ?", [id]);
}
