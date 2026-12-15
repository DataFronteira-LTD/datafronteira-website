import { exec } from "./db.server";

/** Records a 5xx response for the hourly check. Capped so an error storm can't fill the table. */
let errWindow = { start: 0, n: 0 };
export function recordServerError(path: string, status: number, message?: string) {
  const now = Date.now();
  if (now - errWindow.start > 3_600_000) errWindow = { start: now, n: 0 };
  if (++errWindow.n > 200) return;
  exec("INSERT INTO server_errors (path, status, message) VALUES (?, ?, ?)", [path.slice(0, 500), status, message?.slice(0, 500) ?? null]).catch(() => {});
}
