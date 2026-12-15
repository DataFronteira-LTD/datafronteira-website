import { exec, one } from "./db.server";
import { sendMail } from "./mail.server";
import { siteOrigin } from "./newsletter.server";

/** Called by adminSave when a post goes live: tells its author (if someone else published it). */
export async function notifyPublished(postId: string, publisherId: string) {
  const post = await one<{ title: string; slug: string; author_id: string | null; published_at: string | null }>("SELECT title, slug, author_id, published_at FROM blog_posts WHERE id = ?", [postId]);
  await exec("UPDATE blog_posts SET review_requested_at = NULL WHERE id = ?", [postId]);
  if (!post?.author_id || post.author_id === publisherId) return;
  const author = await one<{ email: string }>("SELECT email FROM users WHERE id = ? AND active = 1", [post.author_id]);
  if (!author) return;
  const later = post.published_at && new Date(post.published_at).getTime() > Date.now() + 60_000;
  await sendMail({
    to: author.email,
    subject: later ? `Scheduled: “${post.title}”` : `Your post is live: “${post.title}”`,
    text: later
      ? `Good news — your post “${post.title}” has been approved and will be published on ${new Date(post.published_at!).toUTCString()}.\n\n${siteOrigin()}/blog/${post.slug}`
      : `Good news — your post “${post.title}” has been published.\n\nRead and share it: ${siteOrigin()}/blog/${post.slug}`,
  });
}
