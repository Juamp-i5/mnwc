import { home } from "@/lib/site-content";

/** Los cuatro pasos de un torneo, en una franja a lo ancho del inicio. */
export function HowItWorks() {
  return (
    <section aria-labelledby="asi-se-juega" className="grid gap-4">
      <h2 id="asi-se-juega" className="text-base font-semibold">
        {home.rules.title}
      </h2>
      <ol className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        {home.rules.steps.map((step, index) => (
          <li key={step.title} className="grid content-start gap-1.5 border-t-2 pt-3">
            <span className="flex items-baseline gap-2 font-semibold">
              <span className="text-sm text-primary">{index + 1}</span>
              {step.title}
            </span>
            <span className="text-sm text-muted-foreground">{step.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
