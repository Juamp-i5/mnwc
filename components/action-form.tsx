"use client";

import { startTransition, useActionState, useEffect, useEffectEvent, useRef } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { type FormState } from "@/lib/form-state";
import { shakeInvalidField } from "@/lib/motion";

/** Formulario que conserva lo escrito si hay un error. */
export function ActionForm({
  action,
  submitLabel,
  onSuccess,
  children,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  /** Por ejemplo, cerrar el diálogo que lo contiene. */
  onSuccess?: () => void;
  children: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);

  const succeeded = useEffectEvent(() => onSuccess?.());

  useEffect(() => {
    if (!state.success) return;
    formRef.current?.reset();
    succeeded();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={(event) => {
        // Con action, React reinicia el formulario también cuando hay error.
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      onInvalidCapture={shakeInvalidField}
      className="grid gap-4"
    >
      {children}
      <FormMessage {...state} attempt={state} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-end">
        {pending ? "Enviando…" : submitLabel}
      </Button>
    </form>
  );
}
