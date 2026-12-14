"use client";

import { useActionState, useId } from "react";
import { type ProfileFormState } from "@/app/perfil/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { shakeInvalidField } from "@/lib/motion";

type UsernameFormProps = {
  action: (
    state: ProfileFormState,
    formData: FormData,
  ) => Promise<ProfileFormState>;
  submitLabel: string;
  username?: string;
  next?: string;
};

export function UsernameForm({
  action,
  submitLabel,
  username = "",
  next,
}: UsernameFormProps) {
  const [state, formAction, pending] = useActionState(action, { username });
  // Next conserva ocultas las páginas recientes (Activity): al pasar de
  // /perfil/crear a /perfil quedan dos formularios en el documento, y un id
  // fijo haría que la etiqueta visible apunte al campo oculto.
  const id = useId();

  return (
    <form action={formAction} className="grid gap-4" onInvalidCapture={shakeInvalidField}>
      {next && <input type="hidden" name="next" value={next} />}
      <div className="grid gap-2">
        <Label htmlFor={id}>Nombre de usuario</Label>
        <Input
          id={id}
          name="nombre_usuario"
          defaultValue={state.username}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={3}
          maxLength={30}
          aria-invalid={Boolean(state.error)}
          aria-describedby={`${id}-ayuda ${id}-estado`}
        />
        <p
          id={`${id}-ayuda`}
          className="text-sm text-muted-foreground"
        >
          De 3 a 30 caracteres: letras sin acentos, números, punto, guion y
          guion bajo. Es público.
        </p>
        <p id={`${id}-estado`} aria-live="polite" className="text-sm">
          {state.error && (
            <span className="text-red-700 dark:text-red-400">
              {state.error}
            </span>
          )}
          {state.saved && "Cambios guardados."}
        </p>
      </div>
      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-end">
        {pending ? "Guardando…" : submitLabel}
      </Button>
    </form>
  );
}
