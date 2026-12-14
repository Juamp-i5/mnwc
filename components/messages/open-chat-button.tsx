"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { type FormState } from "@/lib/form-state";

/** Un botón que abre (o crea) una conversación y lleva a ella. */
export function OpenChatButton({
  action,
  fields,
  label,
  variant = "outline",
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string | number>;
  label: string;
  variant?: "default" | "outline";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid justify-items-start gap-2">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? "Abriendo…" : label}
      </Button>
      {state.error && <FormMessage {...state} attempt={state} />}
    </form>
  );
}
