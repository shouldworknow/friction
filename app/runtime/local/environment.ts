export type Environment = "installed" | "development";

export function environmentFor(dev: boolean): Environment {
  return dev ? "development" : "installed";
}

/** The environment variables that choose where an environment keeps its data and its port. */
export function variablesFor(dev: boolean) {
  const prefix = dev ? "FRICTION_DEV_" : "FRICTION_";
  return { dataRoot: `${prefix}DATA_DIR`, port: `${prefix}PORT` };
}
