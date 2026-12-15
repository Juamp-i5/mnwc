"use client";

import Form from "next/form";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/*
  Filtros que se aplican al cambiar un valor. Las páginas vuelven a montar el
  formulario con los filtros nuevos (key), así que el foco vuelve al campo que
  se usaba.

  - Solo cuentan los campos del filtro (con name): no los meses y años del
    calendario, que también avisan cambios.
  - Con el teclado, las flechas cambian un select sin abrirlo: se filtra al
    pulsar Enter o al salir del campo, no en cada tecla.
  - Hasta que la página está lista (o sin JavaScript), un botón «Filtrar».
*/

let refocusId: string | null = null;

const KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

const focusId = (element: Element | null) =>
  element instanceof HTMLElement ? (element.dataset.focusId ?? element.id) || null : null;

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
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    setReady(true);
    if (refocusId) {
      document.getElementById(refocusId)?.focus();
      refocusId = null;
    }

    // El select que se está cambiando con flechas, y si ya cambió.
    let typing: HTMLSelectElement | null = null;
    let pending = false;
    const submit = (focus: string | null) => {
      typing = null;
      pending = false;
      refocusId = focus;
      form.requestSubmit();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLSelectElement)) return;
      if (KEYS.has(event.key)) typing = target;
      else if (event.key === "Enter" && target === typing && pending) {
        event.preventDefault();
        submit(focusId(target));
      }
    };
    const onPointerDown = () => {
      typing = null;
    };
    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      // Nativo: también llega el change que avisa el selector de día.
      if (!target.name || target.form !== form) return;
      if (target === typing) {
        pending = true;
        return;
      }
      submit(focusId(target));
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.target !== typing || !pending) return;
      submit(focusId(event.relatedTarget as Element | null));
    };

    form.addEventListener("keydown", onKeyDown);
    form.addEventListener("pointerdown", onPointerDown);
    form.addEventListener("change", onChange);
    form.addEventListener("focusout", onFocusOut);
    return () => {
      form.removeEventListener("keydown", onKeyDown);
      form.removeEventListener("pointerdown", onPointerDown);
      form.removeEventListener("change", onChange);
      form.removeEventListener("focusout", onFocusOut);
    };
  }, []);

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
