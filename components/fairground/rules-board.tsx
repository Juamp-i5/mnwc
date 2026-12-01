import { home } from "@/lib/site-content";

/** Las reglas pintadas en un solo letrero, renglón por renglón, como lista de precios. */
export function RulesBoard() {
  const { title, steps } = home.rules;
  return (
    <section aria-labelledby="reglas" className="mx-auto grid max-w-6xl gap-8 px-5 pb-12 pt-20">
      <h2 id="reglas" className="rotulo text-4xl sm:text-5xl">
        {title}
      </h2>
      {/* El marco de madera con sus clavos en las esquinas. */}
      <div className="relative rounded-sm border-[0.625rem] border-feria-bermellon bg-feria-lona text-feria-noche shadow-[0_18px_36px_-18px_rgb(0_0_0/0.75)]">
        {["-left-1.5 -top-1.5", "-right-1.5 -top-1.5", "-bottom-1.5 -left-1.5", "-bottom-1.5 -right-1.5"].map(
          (corner) => (
            <span
              key={corner}
              aria-hidden
              className={`absolute ${corner} size-1.5 rounded-full bg-[#5a1410]`}
            />
          ),
        )}
        <ol className="divide-y-2 divide-dashed divide-feria-noche/20 px-5 sm:px-8">
          {steps.map(({ title, text }, index) => (
            <li
              key={title}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-1 py-5 md:grid-cols-[auto_11rem_minmax(0,1fr)]"
            >
              <span
                aria-hidden
                className="row-span-2 grid size-12 place-items-center rounded-full bg-feria-bermellon font-display text-2xl text-feria-lona md:row-span-1"
              >
                {index + 1}
              </span>
              <h3 className="font-display text-xl uppercase">{title}</h3>
              <p className="max-w-[68ch] leading-relaxed text-feria-noche/85">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
