"use client";

import {
  createContext,
  startTransition,
  useContext,
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { type FormState } from "@/lib/form-state";
import { shakeInvalidField } from "@/lib/motion";
import { cn } from "@/lib/utils";

// Cambia tras guardar o deshacer: ResetsOnSave vuelve a montar sus campos.
const VersionContext = createContext("");

/**
 * Los campos que vuelven a su valor guardado al guardar o deshacer, también
 * los que guardan su estado en React. Lo que sube algo al momento (la foto) va
 * fuera, para que no se interrumpa.
 */
export function ResetsOnSave({ children }: { children: React.ReactNode }) {
  const version = useContext(VersionContext);
  return (
    <div key={version} className="contents">
      {children}
    </div>
  );
}

type Saved = FormState & { savedAt: number };

/** Lo que el formulario enviaría, para saber si algo cambió. */
function snapshot(form: HTMLFormElement) {
  return JSON.stringify(
    [...new FormData(form)].map(([key, value]) => [
      key,
      typeof value === "string" ? value : value.name,
    ]),
  );
}

/**
 * Un formulario largo con un solo botón: al cambiar algo aparece abajo una
 * barra fija con «Deshacer» y «Guardar cambios». Los campos van dentro de
 * ResetsOnSave.
 */
export function UnsavedChangesForm({
  action,
  children,
  className,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
}) {
  // savedAt cambia con cada guardado: vuelve a montar los campos con lo nuevo.
  const [state, formAction, pending] = useActionState(
    async (previous: Saved, formData: FormData): Promise<Saved> => {
      const result = await action(previous, formData);
      return {
        ...result,
        savedAt: result.success ? Date.now() : previous.savedAt,
      };
    },
    { savedAt: 0 },
  );
  const formRef = useRef<HTMLFormElement>(null);
  const initial = useRef<string | null>(null);
  const [dirty, setDirty] = useState(false);
  // «Deshacer» vuelve a montar los campos con sus valores iniciales.
  const [undos, setUndos] = useState(0);
  const version = `${state.savedAt}-${undos}`;
  // El mensaje del último envío, hasta que se oculta o se vuelve a enviar.
  const [hidden, setHidden] = useState<Saved | null>(null);
  const message: FormState = hidden === state ? {} : state;

  const check = useCallback(() => {
    // Después de que React pinte el cambio (los campos que usan estado).
    requestAnimationFrame(() => {
      const form = formRef.current;
      if (!form || initial.current === null) return;
      setDirty(snapshot(form) !== initial.current);
    });
  }, []);

  // Al montar y tras cada guardado o «Deshacer», lo actual es lo inicial.
  useEffect(() => {
    const form = formRef.current;
    if (form) initial.current = snapshot(form);
    check();
  }, [version, check]);

  // Un éxito se va solo después de un momento.
  useEffect(() => {
    if (!state.success) return;
    const timer = setTimeout(() => setHidden(state), 3000);
    return () => clearTimeout(timer);
  }, [state]);

  // Los campos de este formulario pueden estar fuera de él (atributo form).
  useEffect(() => {
    const onEvent = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const form = formRef.current;
      if (!form || !target) return;
      const owner = (target as HTMLInputElement).form;
      if (form.contains(target) || owner === form) check();
    };
    const events = ["input", "change", "click", "keyup"] as const;
    for (const name of events) document.addEventListener(name, onEvent, true);
    return () => {
      for (const name of events)
        document.removeEventListener(name, onEvent, true);
    };
  }, [check]);

  // Avisa antes de salir de la página con cambios sin guardar.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const visible = dirty || pending || Boolean(message.error || message.success);

  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        setHidden(state);
        startTransition(() => formAction(formData));
      }}
      onInvalidCapture={shakeInvalidField}
      className={className}
    >
      <VersionContext value={version}>{children}</VersionContext>
      <div
        role="region"
        aria-label="Cambios sin guardar"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 flex justify-center p-3 transition duration-200 motion-reduce:transition-none sm:p-4",
          visible
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0",
        )}
        inert={!visible}
      >
        <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border bg-popover px-4 py-3 text-popover-foreground shadow-lg">
          <div className="min-w-0 text-sm">
            {message.error || message.success ? (
              <FormMessage {...message} attempt={message} />
            ) : (
              <p className="font-medium">Tienes cambios sin guardar.</p>
            )}
          </div>
          {(dirty || pending) && (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => {
                  setHidden(state);
                  setUndos((n) => n + 1);
                }}
              >
                Deshacer
              </Button>
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
