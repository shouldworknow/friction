import { createCsrfMiddleware, createStart } from "@tanstack/react-start";

// The server already refuses what other sites send. This guards the functions pages call as well.
const csrf = createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === "serverFn" });

export const startInstance = createStart(() => ({ requestMiddleware: [csrf] }));
