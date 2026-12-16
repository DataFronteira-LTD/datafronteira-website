import { createFileRoute, notFound } from "@tanstack/react-router";
import { getCertificate, type CertificateData } from "@/lib/engage.functions";
import { longDate } from "@/lib/dates";

export const Route = createFileRoute("/certificate/$token")({
  loader: async ({ params }) => {
    if (!/^[a-f0-9]{32}$/.test(params.token)) throw notFound();
    const c = await getCertificate({ data: { token: params.token } });
    if (!c) throw notFound();
    return c;
  },
  head: ({ loaderData }) => ({ meta: [{ title: loaderData ? `Certificate: ${loaderData.eventTitle}` : "Certificate" }] }),
  component: CertificatePage,
});

function CertificatePage() {
  const c = Route.useLoaderData();
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-4 print:block print:bg-white print:p-0">
      <div className="relative w-full max-w-3xl rounded-xl border-8 border-double border-slate-300 bg-white p-10 text-center shadow-2xl print:max-w-none print:rounded-none print:border-none print:shadow-none md:p-16">
        <div className="pointer-events-none absolute inset-0 opacity-5" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Ctext x='50' y='55' font-size='24' text-anchor='middle' fill='%23000'%3ECERTIFICATE%3C/text%3E%3C/svg%3E\")", backgroundSize: "150px" }} />
        {c.logo && <img src={c.logo} alt="" className="mx-auto mb-6 h-16" />}
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-slate-500">{c.siteName}</p>
        <h1 className="mt-6 font-serif text-4xl font-bold tracking-wide text-slate-800 md:text-5xl">Certificate of Attendance</h1>
        <p className="mt-8 text-lg text-slate-600">This certifies that</p>
        <p className="mt-2 font-serif text-3xl font-bold text-slate-900">{c.name}</p>
        <p className="mt-6 text-lg text-slate-600">attended</p>
        <p className="mt-2 text-xl font-semibold text-slate-800">{c.eventTitle}</p>
        <p className="mt-2 text-slate-600">{longDate(c.date)}</p>
        {c.signatory && (
          <div className="mt-12 inline-block border-t-2 border-slate-300 pt-4 text-sm">
            <p className="font-semibold">{c.signatory}</p>
            {c.signatoryTitle && <p className="text-slate-500">{c.signatoryTitle}</p>}
          </div>
        )}
        <p className="mt-10 text-xs text-slate-400">Ref: {c.ref}</p>
        <button type="button" onClick={() => window.print()} className="mt-8 rounded bg-slate-800 px-6 py-2 text-sm font-semibold text-white hover:bg-slate-700 print:hidden">Print / Save as PDF</button>
      </div>
    </div>
  );
}
