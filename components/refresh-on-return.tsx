"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Al volver a la pestaña, trae lo que haya llegado mientras tanto. */
export function RefreshOnReturn() {
  const router = useRouter();

  useEffect(() => {
    function refresh() {
      if (document.visibilityState === "visible") router.refresh();
    }

    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  return null;
}
