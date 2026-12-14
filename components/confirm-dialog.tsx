"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { FormMessage } from "@/components/form-message";
import { Button, type ButtonProps } from "@/components/ui/button";
import { type FormState } from "@/lib/form-state";
import { shakeInvalidField } from "@/lib/motion";

type ConfirmDialogProps = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  /** Campos ocultos que se envían. */
  fields: Record<string, string | number>;
  label: string;
  /** Nombre accesible del botón, si el texto no basta. */
  ariaLabel?: string;
  title: string;
  description: string;
  confirmLabel: string;
  variant?: ButtonProps["variant"];
  children?: React.ReactNode;
};

export function ConfirmDialog({
  action,
  fields,
  label,
  ariaLabel,
  title,
  description,
  confirmLabel,
  variant = "outline",
  children,
}: ConfirmDialogProps) {
  const [state, formAction, pending] = useActionState(action, {});
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    if (!state.error) dialogRef.current?.close();
  }, [state]);

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={variant}
        aria-label={ariaLabel}
        onClick={() => dialogRef.current?.showModal()}
      >
        {label}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-background p-6 text-foreground backdrop:bg-black/60"
      >
        <form action={formAction} className="grid gap-4" onInvalidCapture={shakeInvalidField}>
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            {title}
          </h2>
          <p
            id={`${id}-description`}
            className="break-words text-sm text-muted-foreground"
          >
            {description}
          </p>
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {children}
          <FormMessage {...state} attempt={state} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => dialogRef.current?.close()}
            >
              Volver
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Enviando…" : confirmLabel}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
