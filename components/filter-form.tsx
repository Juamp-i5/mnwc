"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/*
  Filtros que se aplican al cambiar un valor, sin botón.

  - Se filtra un momento después del último cambio: varias flechas seguidas en
    un select (con teclado cambian el valor sin abrirlo) dan un solo filtro.
  - Solo cuentan los campos del filtro (con name): no los meses y años del
    calendario, que también avisan cambios.
  - Las páginas vuelven a montar el formulario con los filtros nuevos (key): el
    foco vuelve al campo donde estaba, y un cambio que esperaba no se pierde.
  - Hasta que la página está lista (o sin JavaScript), un botón «Filtrar».
*/

const WAIT_MS = 400;

// El campo con el foco y la página del filtro, para no llevarlo a otra.
let refocus: { action: string; id: string } | null = null;

export function FilterForm({
  action,
  label,
  children,
}: {
  action: string;
  label: string;
  children: React.ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    setReady(true);
    if (refocus?.action === action) document.getElementById(refocus.id)?.focus();

    // Dónde está el foco dentro del filtro, para devolverlo al volver a montarse.
    // Se olvida al pasar a otro lugar de la página; no cuando el contenido se
    // oculta mientras carga (entonces no hay a dónde fue).
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      const id = target.dataset.focusId ?? target.id;
      refocus = id ? { action, id } : null;
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && !form.contains(next)) refocus = null;
    };
    form.addEventListener("focusin", onFocusIn);
    form.addEventListener("focusout", onFocusOut);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      // Nativo: también llega el change que avisa el selector de día.
      if (!target.name || target.form !== form) return;
      const id = target.dataset.focusId ?? target.id;
      if (id) refocus = { action, id };
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        form.requestSubmit();
      }, WAIT_MS);
    };
    form.addEventListener("change", onChange);

    return () => {
      form.removeEventListener("change", onChange);
      form.removeEventListener("focusin", onFocusIn);
      form.removeEventListener("focusout", onFocusOut);
      // Un cambio que esperaba cuando llegó el filtro anterior se envía igual.
      if (timer) {
        clearTimeout(timer);
        const query = new URLSearchParams(
          [...new FormData(form)].map(([name, value]) => [name, String(value)]),
        );
        router.push(`${action}?${query}`);
      }
    };
  }, [action, router]);

  return (
    <Form ref={formRef} action={action} aria-label={label} className="filtros">
      {children}
      {!ready && (
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      )}
    </Form>
  );
}
