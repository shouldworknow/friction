// Vite bundles stylesheets imported for their side effects.
declare module "*.css";

// Vite imports a file's text with `?raw`, such as an empty view's scene.
declare module "*.svg?raw" {
  const text: string;
  export default text;
}
