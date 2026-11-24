import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";

export async function SessionMenu() {
  const session = await getSession();

  if (!session) {
    return (
      <Button asChild size="sm">
        <Link href="/auth/login">Entrar</Link>
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {/* Una cuenta anonimizada solo puede salir. */}
      {!session.profile?.anonimizado_en && (
        <Button asChild size="sm" variant="ghost">
          <Link href="/perfil">
            {session.profile?.nombre_usuario ?? "Completar perfil"}
          </Link>
        </Button>
      )}
      <form action={signOut}>
        <Button type="submit" size="sm" variant="outline">
          Salir
        </Button>
      </form>
    </div>
  );
}
