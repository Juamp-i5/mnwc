import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export type Option = [value: string | number, label: string];

export function SelectField({
  name,
  id = name,
  label,
  options,
  defaultValue,
}: {
  name: string;
  /** Si hay dos formularios con el mismo campo en la página. */
  id?: string;
  label: string;
  options: Option[];
  defaultValue?: string | number;
}) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} name={name} defaultValue={defaultValue}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </Select>
    </div>
  );
}

export function InputField({
  name,
  label,
  ...props
}: { name: string; label: string } & React.ComponentProps<"input">) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} required {...props} />
    </div>
  );
}
