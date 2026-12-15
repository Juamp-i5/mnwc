"use client";

import Form from "next/form";
import { useEffect, useRef } from "react";

/*
  Filtros que se aplican al cambiar un valor, sin botón. Las páginas vuelven a
  montar el formulario con los filtros nuevos (key), así que el foco vuelve al
  campo que se cambió: con teclado se sigue filtrando sin perder el lugar.
*/

let refocusId: string | null = null;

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

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    if (refocusId) {
      document.getElementById(refocusId)?.focus();
      refocusId = null;
    }
    // Nativo: también llega el change que avisa el selector de día.
    const onChange = (event: Event) => {
      const target = event.target as HTMLElement;
      refocusId = (target.dataset.focusId ?? target.id) || null;
      form.requestSubmit();
    };
    form.addEventListener("change", onChange);
    return () => form.removeEventListener("change", onChange);
  }, []);

  return (
    <Form ref={formRef} action={action} aria-label={label} className="filtros">
      {children}
    </Form>
  );
}
