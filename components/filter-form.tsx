"use client";

import Form from "next/form";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/*
  Filtros que se aplican en cuanto cambia un valor, sin botón.

  - Solo cuentan los campos del filtro (con name): no los meses y años del
    calendario, que también avisan cambios.
  - Las páginas vuelven a montar el formulario con los filtros nuevos (key): el
    foco vuelve al campo donde estaba.
  - Sin espera: nada queda pendiente que se pierda o se aplique después. Con
    flechas en un select cerrado, cada tecla filtra y gana la última.
  - Hasta que la página está lista (o sin JavaScript), un botón «Filtrar».
*/

// El campo con el foco, por página del filtro: sobrevive a volver a montarse.
let refocus: { action: string; id: string } | null = null;
let hydrated = false;

const idOf = (element: HTMLElement) => element.dataset.focusId ?? element.id;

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
  // Tras la primera carga, el formulario que se vuelve a montar ya no lo muestra.
  const [ready, setReady] = useState(hydrated);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    hydrated = true;
    setReady(true);
    if (refocus?.action === action) {
      const field = document.getElementById(refocus.id);
      field?.focus();
      if (!field) refocus = null;
    } else {
      refocus = null;
    }

    const remember = (element: HTMLElement) => {
      const id = idOf(element);
      refocus = id ? { action, id } : null;
    };
    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      // Nativo: también llega el change que avisa el selector de día.
      if (!target.name || target.form !== form) return;
      remember(target);
      form.requestSubmit();
    };
    const onFocusIn = (event: FocusEvent) => remember(event.target as HTMLElement);
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node) {
        if (!form.contains(next)) refocus = null;
        return;
      }
      // Sin destino: un clic en un espacio vacío, o el formulario que se quita
      // u oculta al cargar. Se sabe un momento después.
      requestAnimationFrame(() => {
        if (form.isConnected && form.checkVisibility() && !form.contains(document.activeElement)) {
          refocus = null;
        }
      });
    };

    form.addEventListener("change", onChange);
    form.addEventListener("focusin", onFocusIn);
    form.addEventListener("focusout", onFocusOut);
    return () => {
      form.removeEventListener("change", onChange);
      form.removeEventListener("focusin", onFocusIn);
      form.removeEventListener("focusout", onFocusOut);
    };
  }, [action]);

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
