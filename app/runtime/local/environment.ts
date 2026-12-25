export type Environment = "installed" | "development";

export function environmentFor(dev: boolean): Environment {
  return dev ? "development" : "installed";
}
