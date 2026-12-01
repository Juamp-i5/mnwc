"use client";

import { useFormStatus } from "react-dom";
import { signInWithProvider } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

const PROVIDERS = [
  { id: "discord", name: "Discord" },
  { id: "google", name: "Google" },
] as const;

type Look = { variant?: "default" | "outline" };

function SubmitButton({ name, variant = "outline" }: { name: string } & Look) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      size="lg"
      className="w-full"
      disabled={pending}
    >
      {pending ? `Abriendo ${name}…` : `Continuar con ${name}`}
    </Button>
  );
}

export function ProviderButtons({
  next,
  variant,
  className = "grid gap-3",
}: { next?: string; className?: string } & Look) {
  return (
    <div className={className}>
      {PROVIDERS.map(({ id, name }) => (
        <form key={id} action={signInWithProvider}>
          <input type="hidden" name="provider" value={id} />
          {next && <input type="hidden" name="next" value={next} />}
          <SubmitButton name={name} variant={variant} />
        </form>
      ))}
    </div>
  );
}
