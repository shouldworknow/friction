import { useToast } from "@friction/design-system";
import { createContext, type ReactNode, use, useEffect, useRef } from "react";

const News = createContext<{ current: string | null }>({ current: null });

export const NewsProvider = ({ children }: { children: ReactNode }) => (
  <News value={useRef<string | null>(null)}>{children}</News>
);

/** Keeps something that just happened for the next page to say, since each page has its own toasts. */
export function useTellNext() {
  const news = use(News);
  return (title: string) => {
    news.current = title;
  };
}

/** Says what the last page left, once, as this page opens. */
export function LatestNews() {
  const news = use(News);
  const toast = useToast();
  const hasOpened = useRef(false);
  useEffect(() => {
    if (hasOpened.current) return;
    hasOpened.current = true;
    if (news.current !== null) toast.show({ title: news.current, tone: "success" });
    news.current = null;
  }, [news, toast]);
  return null;
}
