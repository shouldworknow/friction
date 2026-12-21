import { Toast as BaseToast, type ToastManager } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { createContext, type ReactNode, use, useState } from "react";

import { button, toast } from "../../../styled-system/recipes";
import { Button } from "../button/Button.tsx";
import { Icon } from "../icon/Icon.tsx";
import { type NoticeTone, tones } from "../notice/tones.ts";

export interface ToastOptions {
  /** What just happened, in a sentence, such as "Investigation deleted". */
  title: string;
  /** More about it, when the title isn't enough. */
  description?: string;
  /**
   * Neutral to inform, success for something that went as intended, warning
   * for something that needs attention and error for something that failed.
   */
  tone?: NoticeTone;
  /**
   * One thing a person can do about it, such as undoing what they just did.
   * The toast goes once it's done, and stays a while longer to give a person
   * time to find it. Since it still goes, the page offers the same action
   * too, such as restoring an archived Investigation from where it's listed.
   */
  action?: { label: string; onClick: () => void };
}

export interface Toasts {
  /** Shows a toast, and returns its id. */
  show: (options: ToastOptions) => string;
  /** Takes a toast away before its time, such as once it no longer applies. */
  dismiss: (id: string) => void;
}

// Long enough to read a sentence, and longer to find and use an action.
export const timeouts = { read: 5000, act: 10_000 };

const ToastContext = createContext<Toasts | null>(null);
const { viewport } = toast();

/**
 * Tells a person about something that just happened, such as a Run that
 * started, while they carry on. Each toast goes by itself: it pauses while
 * the pointer or focus is on it, and F6 reaches it from the keyboard. Since
 * it goes, a toast carries nothing a person must read or do, and nothing they
 * can do only from it: an action that can't be undone asks first with a
 * confirmation. Assistive technologies hear each toast in turn, without
 * interrupting: an error a person must act on stays on the page, in a notice.
 *
 * Shell.Root includes one, so use it only where there's no shell: a second
 * would show its toasts in the same corner.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [manager] = useState(() => BaseToast.createToastManager());
  const [toasts] = useState(() => toastsOf(manager));
  return (
    <ToastContext value={toasts}>
      <BaseToast.Provider toastManager={manager}>
        {children}
        <BaseToast.Portal>
          <BaseToast.Viewport className={viewport}>
            <Shown />
          </BaseToast.Viewport>
        </BaseToast.Portal>
      </BaseToast.Provider>
    </ToastContext>
  );
}

/** Shows toasts, within a `ToastProvider`, such as the Shell's. */
export function useToast(): Toasts {
  const toasts = use(ToastContext);
  if (toasts === null) throw new Error("useToast needs a ToastProvider, such as the Shell.");
  return toasts;
}

function toastsOf(manager: ToastManager): Toasts {
  const show = ({ title, description, tone = "neutral", action }: ToastOptions) => {
    const id = manager.add({
      title,
      description,
      type: tone,
      timeout: action ? timeouts.act : timeouts.read,
      ...(action && {
        actionProps: {
          children: action.label,
          onClick: () => {
            action.onClick();
            manager.close(id);
          },
        },
      }),
    });
    return id;
  };
  return { show, dismiss: (id) => manager.close(id) };
}

function Shown() {
  const { toasts } = BaseToast.useToastManager();
  return toasts.map((shown) => <Item key={shown.id} toast={shown} />);
}

function isTone(type: string | undefined): type is NoticeTone {
  return type !== undefined && Object.hasOwn(tones, type);
}

function Item({ toast: shown }: { toast: BaseToast.Root.ToastObject }) {
  const tone = isTone(shown.type) ? shown.type : "neutral";
  const styles = toast({ tone });
  const { label, icon } = tones[tone];
  return (
    // Not swiped away: a pointer on a desktop drags to select text instead.
    <BaseToast.Root toast={shown} swipeDirection={[]} className={styles.toast}>
      <span className={styles.icon}>
        <Icon icon={icon} label={label} />
      </span>
      <BaseToast.Content className={styles.content}>
        {/* A paragraph, since toasts aren't part of the page's outline. */}
        <BaseToast.Title render={<p />} className={styles.title} />
        <BaseToast.Description className={styles.description} />
      </BaseToast.Content>
      <div className={styles.actions}>
        {shown.actionProps && (
          <BaseToast.Action className={button({ tone: "secondary", size: "small" })} />
        )}
        <BaseToast.Close render={<Button size="small" icon={X} label="Dismiss" />} />
      </div>
    </BaseToast.Root>
  );
}
