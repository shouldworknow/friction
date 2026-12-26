import { Button } from "@friction/design-system";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

/** Asks the server again for what the page shows. */
export function Again({ onTry }: { onTry?: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const tryAgain = async () => {
    await queryClient.refetchQueries({ type: "active" });
    onTry?.();
    await router.invalidate();
  };
  return <Button onClick={() => void tryAgain()}>Try again</Button>;
}
