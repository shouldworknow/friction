import { Effect } from "effect";
import { route } from "../routes.ts";
import { openContract, type OpenResponse } from "./contract.ts";

export type LetBrowserIn = () => typeof OpenResponse.Type;

export const openRoute = (letBrowserIn: LetBrowserIn) =>
  route(openContract, () => ({ open: () => Effect.sync(letBrowserIn) }));
