export default {
  extends: ["@commitlint/config-conventional"],
  defaultIgnores: false,
  ignores:
    process.env["FRICTION_LOCAL_COMMIT"] === "1"
      ? [(message: string) => /^(?:fixup!|squash!|wip:) \S/.test(message)]
      : [],
  rules: {
    // Preserve names such as GitHub and Vite+ at the start of a subject.
    "subject-case": [0],
  },
};
