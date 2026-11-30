"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const escuro = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(escuro ? "light" : "dark")}
      className="item-menu rounded-full p-2 text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
      aria-label={escuro ? "Usar modo claro" : "Usar modo escuro"}
      title={escuro ? "Usar modo claro" : "Usar modo escuro"}
    >
      {/* Os dois ícones são renderizados; o CSS escolhe, evitando diferença entre servidor e cliente. */}
      <Sun className="hidden h-5 w-5 dark:block" aria-hidden="true" />
      <Moon className="h-5 w-5 dark:hidden" aria-hidden="true" />
    </button>
  );
}
