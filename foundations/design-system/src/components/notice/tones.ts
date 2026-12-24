import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";

/** What kind of message it is, shared by notices and toasts. */
export type NoticeTone = "neutral" | "success" | "warning" | "error";

/** Each tone's icon, and its name for assistive technologies. */
export const tones = {
  neutral: { label: "Note", icon: Info },
  success: { label: "Success", icon: CircleCheck },
  warning: { label: "Warning", icon: TriangleAlert },
  error: { label: "Error", icon: CircleX },
} as const satisfies Record<NoticeTone, unknown>;
