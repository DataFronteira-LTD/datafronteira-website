import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { FileText, LayoutTemplate, Search as SearchIcon } from "lucide-react";
import { SiteShell } from "@/components/site/SiteShell";
import { searchSite } from "@/lib/content.functions";

export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({ q: typeof s.q === "string" && s.q ? s.q : undefined }),
  head: () => ({
    meta: [{ title: "Search | DataFronteira" }, { name: "description", content: "Search DataFronteira pages and articles." }, { name: "robots", content: "noindex" }],
  }),
  component: SearchPage,
});

function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

function Section({ icon: Icon, title, children }: { icon: typeof FileText; title: string; children: React.ReactNode }) {
  return (
    <div className="mb-10">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Icon className="h-4 w-4 text-accent" /> {title}</h2>
      <ul className="space-y-3">{children}</ul>
    </div>
  );
}

function SearchPage() {
  const { q: initial } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [q, setQ] = useState(initial ?? "");
  const term = useDebounced(q.trim());
  const search = useServerFn(searchSite);
  useEffect(() => {
    navigate({ search: { q: term || undefined }, replace: true });
  }, [term, navigate]);
  const { data, isFetching } = useQuery({ queryKey: ["search", term], enabled: term.length >= 2, queryFn: () => search({ data: { q: term } }) });
  const total = data ? data.posts.length + data.pages.length : 0;
  const str = (v: unknown) => (v == null ? "" : String(v));

  return (
    <SiteShell>
      <section className="bg-mesh">
        <div className="container-narrow pb-14 pt-36">
          <h1 className="text-balance text-4xl font-bold md:text-5xl">Search</h1>
          <div className="mt-6 flex items-center gap-2 glass card-shadow rounded-xl p-2">
            <SearchIcon className="ml-2 h-5 w-5 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages and articles…" className="w-full bg-transparent px-2 py-2 text-foreground outline-none placeholder:text-muted-foreground" autoFocus />
          </div>
        </div>
      </section>

      <section className="container-narrow py-12">
        {term.length < 2 && <p className="text-muted-foreground">Type at least two characters to search.</p>}
        {term.length >= 2 && isFetching && !data && <p className="text-muted-foreground">Searching…</p>}
        {term.length >= 2 && data && total === 0 && <p className="text-muted-foreground">No results for "{term}".</p>}

        {data && data.pages.length > 0 && (
          <Section icon={LayoutTemplate} title="Pages">
            {data.pages.map((p) => (
              <li key={str(p.slug)} className="glass rounded-xl p-5">
                <Link to={(str(p.slug) === "home" ? "/" : `/${str(p.slug)}`) as never} className="font-semibold hover:text-accent">{str(p.title)}</Link>
                {str(p.meta_description) && <p className="mt-1 text-sm text-muted-foreground">{str(p.meta_description)}</p>}
              </li>
            ))}
          </Section>
        )}
        {data && data.posts.length > 0 && (
          <Section icon={FileText} title="Blog posts">
            {data.posts.map((p) => (
              <li key={str(p.id)} className="glass rounded-xl p-5">
                <Link to="/blog/$slug" params={{ slug: str(p.slug) }} className="font-semibold hover:text-accent">{str(p.title)}</Link>
                {str(p.excerpt) && <p className="mt-1 text-sm text-muted-foreground">{str(p.excerpt)}</p>}
              </li>
            ))}
          </Section>
        )}
      </section>
    </SiteShell>
  );
}
