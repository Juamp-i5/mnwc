/** Casillas con el mismo name, como etiquetas que se marcan: el formulario manda todas las marcadas. */
export function CheckboxGroup({
  name,
  legend,
  options,
  checked = [],
  hint,
}: {
  name: string;
  legend: string;
  options: [value: string, label: React.ReactNode][];
  checked?: string[];
  hint?: string;
}) {
  const hintId = hint ? `${name}-ayuda` : undefined;
  return (
    <fieldset className="grid gap-2" aria-describedby={hintId}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map(([value, label]) => (
          <label
            key={value}
            className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm transition-colors hover:bg-accent has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            <input
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={checked.includes(value)}
              className="size-4 accent-primary focus-visible:outline-none"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
