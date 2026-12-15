export function ListingHeader({ eyebrow, title, subtitle, children }: { eyebrow?: string; title: string; subtitle?: string; children?: React.ReactNode }) {
  // Last word of the title in the brand gradient, like the page headers.
  const words = title.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : "";
  return (
    <section className="bg-mesh pb-16 pt-36">
      <div className="container-narrow max-w-4xl text-center">
        {eyebrow && <span className="mb-4 block text-sm font-medium uppercase tracking-wider text-accent">{eyebrow}</span>}
        <h1 className="mb-6 font-display text-5xl font-bold md:text-6xl">{words.join(" ")}{last && <> <span className="text-gradient">{last}</span></>}</h1>
        {subtitle && <p className="mx-auto max-w-2xl text-xl text-muted-foreground">{subtitle}</p>}
        {children}
      </div>
    </section>
  );
}
