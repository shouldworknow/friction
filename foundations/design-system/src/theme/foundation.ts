import { css } from "../../styled-system/css";

export const foundation = {
  page: css({ layerStyle: "page", padding: "8", display: "grid", gap: "10" }),
  section: css({ display: "grid", gap: "3" }),
  heading: css({ textStyle: "heading.20", margin: "0" }),
  text: css({ textStyle: "interface.13", color: "text.muted", maxWidth: "measure", margin: "0" }),
  name: css({ textStyle: "record.12", color: "text.default" }),
  value: css({ textStyle: "record.12", color: "text.muted", margin: "0" }),
};
