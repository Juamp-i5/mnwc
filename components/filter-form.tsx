"use client";

import Form from "next/form";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/*
  Filtros que se aplican al cambiar un valor, sin botón.

  - Se filtra un momento después del último cambio: varias flechas seguidas en
    un select (con teclado cambian el valor sin abrirlo) dan un solo filtro.
  - Solo cuentan los campos del filtro (con name): no los meses y años del
    calendario, que también avisan cambios.
  - Las páginas vuelven a montar el formulario con los filtros nuevos (key): el
    foco vuelve al campo donde estaba, y un cambio hecho mientras cargaba el
    filtro anterior se envía al volver a montarse.
  - Si la persona se va (un enlace fuera del filtro o «atrás»), lo pendiente
    se descarta: no la regresa.
  - Hasta que la página está lista (o sin JavaScript), un botón «Filtrar».
*/

const WAIT_MS = 400;

// Lo que sobrevive a volver a montarse, por página del filtro.
let refocus: { action: string; id: string } | null = null;
let pending: { action: string; form: FormData } | null = null;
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

    if (refocus?.action === action) document.getElementById(refocus.id)?.focus();
    refocus = null;
    if (pending?.action === action) {
      // Los valores del cambio que esperaba, sobre los que trajo el filtro.
      for (const [name, value] of pending.form) {
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLSelectElement || field instanceof HTMLInputElement) {
          if (field.type === "checkbox") field.checked = true;
          else field.value = String(value);
        }
      }
      for (const box of form.querySelectorAll<HTMLInputElement>("input[type=checkbox][name]")) {
        if (!pending.form.has(box.name)) box.checked = false;
      }
      pending = null;
      form.requestSubmit();
    }
    pending = null;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => clearTimeout(timer);
    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      // Nativo: también llega el change que avisa el selector de día.
      if (!target.name || target.form !== form) return;
      const id = idOf(target);
      if (id) refocus = { action, id };
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        form.requestSubmit();
      }, WAIT_MS);
    };
    // Dónde está el foco dentro del filtro. Se olvida al salir a otro lugar;
    // no cuando el contenido se oculta mientras carga.
    const onFocusIn = (event: FocusEvent) => {
      const id = idOf(event.target as HTMLElement);
      refocus = id ? { action, id } : null;
    };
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
    // Un enlace fuera del filtro: la persona se va.
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a");
      if (link && !form.contains(link)) cancel();
    };

    form.addEventListener("change", onChange);
    form.addEventListener("focusin", onFocusIn);
    form.addEventListener("focusout", onFocusOut);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", cancel);
    return () => {
      form.removeEventListener("change", onChange);
      form.removeEventListener("focusin", onFocusIn);
      form.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", cancel);
      // Llegó el filtro anterior con un cambio esperando: se envía al volver a
      // montarse en esta página. Si se montara otra, se descarta.
      if (timer) {
        clearTimeout(timer);
        pending = { action, form: new FormData(form) };
      }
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
