"use client";

import { useActionState } from "react";
import { signInWithEmail } from "@/app/auth/actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Entrar con un enlace al correo de la cuenta, el mismo de Google o Discord. */
export function EmailLogin({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signInWithEmail, {});
  return (
    <form action={action} className="grid gap-3">
      {next && <input type="hidden" name="next" value={next} />}
      <div className="grid gap-2">
        <Label htmlFor="correo">Correo</Label>
        <Input
          id="correo"
          name="correo"
          type="email"
          autoComplete="email"
          required
          aria-describedby="correo_ayuda"
        />
        <p id="correo_ayuda" className="text-xs text-muted-foreground">
          El de tu cuenta de Google o Discord. Te enviamos un enlace para entrar.
        </p>
      </div>
      <FormMessage {...state} />
      <Button type="submit" variant="outline" size="lg" className="w-full" disabled={pending}>
        {pending ? "Enviando…" : "Enviarme un enlace"}
      </Button>
    </form>
  );
}
