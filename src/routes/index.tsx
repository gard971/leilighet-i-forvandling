import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, Bell, Check, CheckCheck, Cuboid, ListChecks, MessagesSquare, Paintbrush, Ruler, ShieldCheck, ShoppingCart, Smartphone, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { isStandalone } from "@/lib/push-client";

export const Route = createFileRoute("/")({
  head: () => pageHead("Oppussing med oversikt", "Samle gjøremål, idéer og innkjøp for oppussingen. Utforsk plantegningen i 3D og planlegg sammen med husstanden i Rom for rom."),
  component: LandingPage,
});

const FEATURES = [
  { icon: ListChecks, title: "Fra stor plan til små gjøremål", text: "Samle det som skal gjøres, knytt det til et rom og legg ved bilder. Huk av etter hvert som dere blir ferdige." },
  { icon: MessagesSquare, title: "Bli enige om de gode idéene", text: "Drøft farger, møbler og løsninger. Del bilder, filer og lenker, stem på forslag og marker det dere velger." },
  { icon: ShoppingCart, title: "En handleliste dere deler", text: "Hold orden på varer, butikker og anslåtte priser. Se hva som gjenstår, og huk av når noe er kjøpt." },
  { icon: Cuboid, title: "Se boligen før dere setter i gang", text: "Last opp plantegningen, finn rom med AI og juster selv. Utforsk en enkel 3D-modell med døråpninger." },
  { icon: Paintbrush, title: "Prøv farger og innredning", text: "Sett målestokk med én kjent vegg, stå inne i rommet og prøv veggfarger, enkle møbler og kjøkkeninnredning." },
  { icon: Bell, title: "Alle følger med underveis", text: "Del boligen med husstanden og få varsler om gjøremål, drøftinger og innkjøp. Velg selv hvilke varsler du vil ha." },
];

function LandingPage() {
  const navigate = useNavigate();

  useEffect(() => {
    // Some phones keep the page they were installed from instead of start_url.
    if (isStandalone()) void navigate({ to: "/gjoremal", replace: true });
  }, [navigate]);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a href="#innhold" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">Hopp til innhold</a>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <Link to="/" className="flex items-center gap-3 font-display text-lg font-bold" aria-label="Rom for rom – forsiden">
          <img src="/icon-192.png" alt="" width={40} height={40} className="rounded-xl" /> Rom for rom
        </Link>
        <nav aria-label="Forsidemeny" className="flex items-center gap-6">
          <a href="#funksjoner" className="hidden text-sm font-medium text-muted-foreground hover:text-foreground sm:block">Funksjoner</a>
          <Button asChild variant="outline" className="h-10 rounded-full"><Link to="/gjoremal">Åpne appen <ArrowRight /></Link></Button>
        </nav>
      </header>

      <main id="innhold">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-16 sm:px-8 sm:pt-16 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:pb-24">
          <div>
            <p className="mb-6 flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase"><span className="size-2 rounded-full bg-brand" /> Et felles sted for oppussingen</p>
            <h1 className="max-w-xl text-5xl leading-[1.05] font-bold tracking-tight sm:text-6xl lg:text-7xl">Store planer.<br />Små steg.<br /><span className="text-brand">Rom for rom.</span></h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground">Fra den første idéen til det siste malingsstrøket. Samle gjøremål, beslutninger og innkjøp – og planlegg boligen sammen.</p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Button asChild size="lg" className="h-12 rounded-full px-7"><Link to="/logg-inn">Kom i gang <ArrowRight /></Link></Button>
              <a href="#funksjoner" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold hover:text-brand">Se hva du kan gjøre <ArrowDown className="size-4" /></a>
            </div>
            <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4" /> Én bolig. Hele husstanden. Ingen e-post nødvendig.</p>
          </div>
          <AppPreview />
        </section>

        <div className="border-y border-border bg-secondary/50">
          <div className="mx-auto grid max-w-6xl gap-4 px-5 py-6 text-sm font-medium sm:grid-cols-3 sm:px-8">
            <p className="flex items-center gap-3"><Users className="size-5 text-brand" /> Planlegg sammen, ikke hver for dere</p>
            <p className="flex items-center gap-3"><ShieldCheck className="size-5 text-brand" /> Egen kode og invitasjon til hver bolig</p>
            <p className="flex items-center gap-3"><Smartphone className="size-5 text-brand" /> Rett på hjemskjermen, iPhone og Android</p>
          </div>
        </div>

        <section id="funksjoner" className="mx-auto max-w-6xl scroll-mt-8 px-5 py-16 sm:px-8 sm:py-24">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs font-semibold tracking-[0.16em] text-brand uppercase">Mindre kaos. Mer oversikt.</p>
            <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Alt dere planlegger,<br />samlet på ett sted.</h2>
            <p className="mt-4 text-muted-foreground">Slutt å lete etter den lenken, det bildet eller den listen. Her henger rommene og planene sammen.</p>
          </div>
          <div className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <article key={title} className="border-t border-border pt-6">
                <Icon className="mb-5 size-7 text-brand" strokeWidth={1.6} />
                <h3 className="text-xl font-bold">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </article>
            ))}
          </div>
          <p className="mt-10 text-xs leading-relaxed text-muted-foreground">AI foreslår rom og døråpninger; dere kontrollerer og justerer. I testfasen får hver bolig én AI-lesing, og en AI-kode gir flere. 3D og veggfarger er til planlegging, ikke nøyaktige bygge- eller fargeprøver.</p>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 sm:pb-24">
          <div className="grid gap-10 rounded-3xl bg-primary px-6 py-10 text-primary-foreground sm:px-10 lg:grid-cols-[1fr_1.1fr] lg:p-14">
            <div><p className="text-xs font-semibold tracking-[0.16em] uppercase opacity-75">Enkelt å komme i gang</p><h2 className="mt-4 text-3xl font-bold sm:text-4xl">Fra «vi burde»<br />til «nå gjør vi det».</h2><p className="mt-5 max-w-sm text-sm leading-relaxed opacity-80">Bruk appen i nettleseren, eller legg den til på hjemskjermen for å ha planen med deg.</p></div>
            <ol className="grid gap-7">
              {[
                ["Opprett en bolig", "Velg navn på boligen og deg selv. Du får en husstandskode som du tar vare på."],
                ["Inviter de du pusser opp med", "Del koden eller en invitasjonslenke. Alle får tilgang til den samme planen."],
                ["Ta ett rom om gangen", "Legg inn rom og gjøremål, last opp plantegningen og begynn å samle idéene."],
              ].map(([title, text], index) => <li key={title} className="flex gap-4"><span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary-foreground/30 font-display">{index + 1}</span><div><h3 className="text-lg font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed opacity-80">{text}</p></div></li>)}
            </ol>
          </div>
        </section>

        <section className="px-5 pb-20 text-center sm:pb-24">
          <h2 className="text-3xl font-bold sm:text-4xl">Klar for det første rommet?</h2>
          <p className="mt-4 text-muted-foreground">Gi oppussingen et sted å starte.</p>
          <Button asChild size="lg" className="mt-7 h-12 rounded-full px-8"><Link to="/logg-inn">Start planleggingen <ArrowRight /></Link></Button>
        </section>
      </main>
      <footer className="border-t border-border"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm sm:px-8"><span className="font-display font-bold">Rom for rom</span><p className="text-muted-foreground">Laget for hjemmet dere skal skape.</p><Link to="/gjoremal" className="font-medium hover:text-brand">Til appen →</Link></div></footer>
    </div>
  );
}

function AppPreview() {
  return (
    <div className="landing-preview relative rounded-[2rem] bg-secondary p-5 sm:p-8" aria-label="Illustrasjon med eksempel på plantegning og gjøremål">
      <div className="relative rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div className="flex items-center justify-between"><div><p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">Boligen vår</p><h2 className="mt-1 text-2xl font-bold">Plass til nye planer.</h2></div><Cuboid className="size-6 text-brand" /></div>
        <div className="landing-plan my-6 grid h-56 grid-cols-[1.25fr_1fr] grid-rows-[1fr_0.75fr] gap-2 border-4 border-primary/70 bg-background p-2 sm:h-64" aria-hidden="true">
          <div className="flex flex-col items-center justify-center border-2 border-primary/50 bg-brand-soft"><span className="font-display text-lg font-bold">Stue</span><span className="mt-1 text-xs text-muted-foreground">3 gjøremål</span><div className="mt-4 h-5 w-16 rounded-md border-2 border-primary/30 bg-card" /></div>
          <div className="flex flex-col items-center justify-center border-2 border-primary/50 bg-secondary"><span className="font-display font-bold">Soverom</span><div className="mt-3 h-10 w-8 rounded-sm border-2 border-primary/30 bg-card" /></div>
          <div className="flex items-center justify-center border-2 border-primary/50 bg-muted"><span className="font-display font-bold">Kjøkken</span></div>
          <div className="flex items-center justify-center border-2 border-primary/50 bg-accent"><span className="font-display font-bold">Bad</span></div>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-medium"><span className="flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5"><Ruler className="size-3.5" /> Ekte målestokk</span><span className="flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5"><Paintbrush className="size-3.5" /> Prøv veggfarger</span></div>
      </div>
      <div className="relative mt-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:ml-10">
        <div className="mb-3 flex items-center justify-between"><h3 className="font-bold">Ett steg nærmere</h3><span className="rounded-full bg-brand-soft px-2 py-1 text-[10px] font-semibold">STUE</span></div>
        <div className="flex items-center gap-3 border-b border-border pb-3 text-sm"><span className="flex size-5 items-center justify-center rounded-full bg-success text-primary-foreground"><Check className="size-3" /></span><span className="text-muted-foreground line-through">Velge veggfarge</span><CheckCheck className="ml-auto size-4 text-success" /></div>
        <div className="mt-3 flex items-center gap-3 text-sm"><span className="size-5 rounded-full border-2 border-input" /><span>Male veggene</span></div>
      </div>
      <p className="mt-4 text-center text-[10px] tracking-wide text-muted-foreground">Eksempelvisning · ikke data fra en bolig</p>
    </div>
  );
}
