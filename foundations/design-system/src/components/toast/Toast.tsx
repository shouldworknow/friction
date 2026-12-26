import { Toast as BaseToast, type ToastManager } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { createContext, type ReactNode, use, useEffect, useState } from "react";

import { button, toast } from "../../../styled-system/recipes";
import { token } from "../../../styled-system/tokens";
import { Button } from "../button/Button.tsx";
import { Icon } from "../icon/Icon.tsx";
import { type NoticeTone, tones } from "../notice/tones.ts";
import { useToastKeys } from "./keyboard.ts";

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
   * too, such as restoring an archived investigation from where it's listed.
   */
  action?: { label: string; onClick: () => void };
}

export interface Toasts {
  /** Shows a toast, and returns its id. */
  show: (options: ToastOptions) => string;
  /** Takes a toast away before its time, such as once it no longer applies. */
  dismiss: (id: string) => void;
}

export const timeouts = { read: 5000, act: 10_000 };

const ToastContext = createContext<Toasts | null>(null);
const { viewport } = toast();

/**
 * Tells a person about something that just happened, such as a run that
 * started, while they carry on. Show one with `useToast`, within a
 * `ToastProvider`. `Shell.Root` includes one, so add one only where there's
 * no shell: a second would show its toasts in the same corner.
 *
 * ## When to use
 *
 * - **Neutral**, the default, to inform, such as a run that started.
 * - **Success** for something that went as intended, such as an archived
 *   investigation.
 * - **Warning** for something that needs attention, such as an interrupted
 *   run.
 * - **Error** for something that failed, such as a run that couldn't start.
 * - **An action** for one thing a person can do about it, such as undoing
 *   what they just did. Since the toast goes, the page offers the same action
 *   too.
 *
 * Show one with `show({ title, description, tone, action })`, which returns
 * its id. Its title says what just happened, in a sentence; a description, a
 * tone and an action are there when they help. Take it away with
 * `dismiss(id)` once it no longer applies, such as when the run it announced
 * finishes.
 *
 * Toasts that arrive together, such as three runs finishing, stack in the
 * corner: the newest in front and the two before it peeking above it. Pointing
 * at the stack, or moving focus into it, fans it out, newest at the bottom.
 * Three show at a time, so they never cover much of the page: beyond that,
 * the oldest makes way for the newest.
 *
 * ## Avoid
 *
 * - Anything a person must read or do, since a toast goes by itself: use a
 *   `Notice`, which stays while it applies, such as for an error a person
 *   must act on.
 * - An action that can't be undone: ask first, with a `Confirmation`.
 *
 * ## Accessibility
 *
 * - Each toast goes by itself after long enough to read it, and one with an
 *   action stays longer. Every toast pauses while the pointer or focus is
 *   on the stack.
 * - F8 reaches the toasts from the keyboard, marking their edge and fanning
 *   them out, and Tab moves through them and their buttons, newest first.
 *   F8 again goes back. F6, which Base UI uses, is left to the browser,
 *   which moves to its address bar with it.
 * - Assistive technologies hear each toast in turn, without interrupting,
 *   an error too.
 * - Its icon names its tone, such as "Warning", and its tint repeats it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [manager] = useState(() => BaseToast.createToastManager());
  const [{ toasts, showEarly }] = useState(() => toastsOf(manager));
  useEffect(showEarly, [showEarly]);
  return (
    <ToastContext value={toasts}>
      <BaseToast.Provider toastManager={manager}>
        {children}
        <BaseToast.Portal>
          <Stack />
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

function toastsOf(manager: ToastManager) {
  // Base UI ignores toasts until its provider runs, after what's within it.
  let early: Parameters<ToastManager["add"]>[0][] | null = [];

  const show = ({ title, description, tone = "neutral", action }: ToastOptions) => {
    const options = {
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
    };
    const id = manager.add(options);
    early?.push({ ...options, id });
    return id;
  };
  const dismiss = (id: string) => {
    early = early?.filter((shown) => shown.id !== id) ?? null;
    manager.close(id);
  };
  const showEarly = () => {
    for (const shown of early ?? []) manager.add(shown);
    early = null;
  };
  return { toasts: { show, dismiss } satisfies Toasts, showEarly };
}

function Stack() {
  const { toasts } = BaseToast.useToastManager();
  useToastKeys();
  const staying = toasts.filter(
    ({ limited, transitionStatus }) => !limited && transitionStatus !== "ending",
  );
  const heights = staying.reduce((sum, { height = 0 }) => sum + height, 0);
  const fanned = {
    height: `calc(${heights}px + ${staying.length - 1} * ${token.var("spacing.2")})`,
  };
  return (
    <BaseToast.Viewport className={viewport} style={({ expanded }) => (expanded ? fanned : {})}>
      {toasts.map((shown, index) => (
        <Item key={shown.id} toast={shown} layer={toasts.length - index} />
      ))}
    </BaseToast.Viewport>
  );
}

function isTone(type: string | undefined): type is NoticeTone {
  return type !== undefined && Object.hasOwn(tones, type);
}

function Item({ toast: shown, layer }: { toast: BaseToast.Root.ToastObject; layer: number }) {
  const tone = isTone(shown.type) ? shown.type : "neutral";
  const styles = toast({ tone });
  const { label, icon } = tones[tone];
  return (
    // Swiping would get in the way of selecting text.
    <BaseToast.Root
      toast={shown}
      swipeDirection={[]}
      className={styles.toast}
      style={{ zIndex: layer }}
    >
      <BaseToast.Content className={styles.content}>
        <span className={styles.icon}>
          <Icon icon={icon} label={label} />
        </span>
        <div className={styles.text}>
          {/* A heading would add toasts to the page's outline. */}
          <BaseToast.Title render={<p />} className={styles.title} />
          <BaseToast.Description className={styles.description} />
        </div>
        <div className={styles.actions}>
          {shown.actionProps && (
            <BaseToast.Action className={button({ emphasis: "plain", size: "small" })} />
          )}
          <BaseToast.Close render={<Button size="small" icon={X} label="Dismiss" />} />
        </div>
      </BaseToast.Content>
    </BaseToast.Root>
  );
}
