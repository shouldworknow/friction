import type { ReactNode } from "react";

import { Button } from "../button/Button.tsx";
import { ToastProvider, type ToastOptions, useToast } from "./Toast.tsx";

interface ShowToastsProps {
  toasts: ToastOptions[];
  children?: ReactNode;
}

export function ShowToastsButton({ toasts, children = "Show" }: ShowToastsProps) {
  const { show } = useToast();
  return (
    <Button
      onClick={() => {
        for (const toast of toasts) show(toast);
      }}
    >
      {children}
    </Button>
  );
}

export function ShowToasts({ toasts }: Pick<ShowToastsProps, "toasts">) {
  return (
    <ToastProvider>
      <ShowToastsButton toasts={toasts} />
    </ToastProvider>
  );
}
