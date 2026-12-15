"use client";

import Form from "next/form";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/*
  Filtros que se aplican en cuanto cambia un valor, sin botón.

  - Solo cuentan los campos del filtro (con name): no los meses y años del
    calendario, que también avisan cambios.
  - Las páginas vuelven a montar el formulario con los filtros nuevos (key): el
    foco vuelve al campo que se cambió, solo justo después de ese filtro y si la
    persona no se fue a otro lado (foco o clic) mientras cargaba.
  - Sin espera: nada queda pendiente. Con flechas en un select cerrado, cada
    tecla filtra y gana la última; el filtro reemplaza la entrada del historial
    y no mueve la página.
  - Hasta que la página está lista (o sin JavaScript), un botón «Filtrar»; si
    algo cambió antes, se queda para aplicarlo.
*/

// El campo que se cambió, para devolverle el foco al volver a montarse.
let refocus: { action: string; id: string; at: number } | null = null;
const REFOCUS_MS = 10_000;
let hydrated = false;

/** Si algún campo ya no tiene el valor con el que se mostró. */
function changedSinceRender(form: HTMLFormElement) {
  return [...form.elements].some((field) => {
    if (field instanceof HTMLSelectElement && field.name) {
      const options = [...field.options];
      // Si el valor de la URL no está en la lista, el navegador elige la
      // primera opción: no es un cambio de la persona.
      if (!options.some((option) => option.defaultSelected)) return false;
      return options.some((option) => option.selected !== option.defaultSelected);
    }
    if (field instanceof HTMLInputElement && field.name) {
      if (field.type === "checkbox" || field.type === "radio") return field.checked !== field.defaultChecked;
      // El campo oculto del día lo controla React: no cuenta.
      return field.type !== "hidden" && field.value !== field.defaultValue;
    }
    return false;
  });
}

/** La persona se fue a otro lado: ya no se le devuelve el foco. */
function forgetIfElsewhere(event: Event) {
  if (!refocus || !(event.target instanceof Node)) return;
  if (!document.getElementById(refocus.id)?.contains(event.target)) refocus = null;
}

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
    const firstLoad = !hydrated;
    hydrated = true;
    // Si algo cambió mientras la página cargaba (o el navegador restauró
    // valores viejos), el botón se queda para aplicarlo: enviar solo podría
    // reemplazar el filtro de un enlace compartido.
    if (!(firstLoad && changedSinceRender(form))) setReady(true);

    const focused = document.activeElement;
    const nobodyFocused = !focused || focused === document.body;
    if (refocus?.action === action && nobodyFocused && Date.now() - refocus.at < REFOCUS_MS) {
      document.getElementById(refocus.id)?.focus();
    }
    refocus = null;

    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      // Nativo: también llega el change que avisa el selector de día.
      if (!target.name || target.form !== form) return;
      const id = target.dataset.focusId ?? target.id;
      refocus = id ? { action, id, at: Date.now() } : null;
      form.requestSubmit();
    };
    form.addEventListener("change", onChange);
    document.addEventListener("focusin", forgetIfElsewhere);
    document.addEventListener("pointerdown", forgetIfElsewhere);
    return () => {
      form.removeEventListener("change", onChange);
      document.removeEventListener("focusin", forgetIfElsewhere);
      document.removeEventListener("pointerdown", forgetIfElsewhere);
    };
  }, [action]);

  return (
    <Form ref={formRef} action={action} replace scroll={false} aria-label={label} className="filtros">
      {children}
      {!ready && (
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      )}
    </Form>
  );
}
