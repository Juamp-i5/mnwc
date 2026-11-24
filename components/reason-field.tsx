import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Motivo de una corrección de admin. */
export function ReasonField({ id }: { id: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Motivo (solo lo ve la administración)</Label>
      <Input id={id} name="motivo" autoComplete="off" required maxLength={500} />
    </div>
  );
}
