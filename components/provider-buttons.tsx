"use client";

import { useFormStatus } from "react-dom";
import { signInWithProvider } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

const PROVIDERS = [
  { id: "discord", name: "Discord" },
  { id: "google", name: "Google" },
] as const;

function SubmitButton({ name }: { name: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="outline"
      size="lg"
      className="w-full"
      disabled={pending}
    >
      {pending ? `Abriendo ${name}…` : `Continuar con ${name}`}
    </Button>
  );
}

export function ProviderButtons({ next }: { next?: string }) {
  return (
    <div className="grid gap-3">
      {PROVIDERS.map(({ id, name }) => (
        <form key={id} action={signInWithProvider}>
          <input type="hidden" name="provider" value={id} />
          {next && <input type="hidden" name="next" value={next} />}
          <SubmitButton name={name} />
        </form>
      ))}
    </div>
  );
}
