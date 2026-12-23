import { css } from "../../styled-system/css";

/** Shared by the foundations pages, so they read as one set. */
export const foundation = {
  page: css({ layerStyle: "page", padding: "8", display: "grid", gap: "10" }),
  section: css({ display: "grid", gap: "3" }),
  heading: css({ textStyle: "heading.20", margin: "0" }),
  text: css({ textStyle: "interface.13", color: "text.muted", maxWidth: "measure", margin: "0" }),
  // A token's name and value, in a list of them.
  name: css({ textStyle: "record.12", color: "text.default" }),
  value: css({ textStyle: "record.12", color: "text.muted", margin: "0" }),
};
