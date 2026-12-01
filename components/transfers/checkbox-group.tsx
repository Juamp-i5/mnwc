/** Casillas con el mismo name: el formulario manda todas las marcadas. */
export function CheckboxGroup({
  name,
  legend,
  options,
  checked = [],
  hint,
}: {
  name: string;
  legend: string;
  options: [value: string, label: string][];
  checked?: string[];
  hint?: string;
}) {
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      {hint && <p className="mb-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
        {options.map(([value, label]) => (
          <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={checked.includes(value)}
              className="size-4 accent-primary"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
