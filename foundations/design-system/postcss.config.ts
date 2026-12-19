export default {
  // Find the Panda config from any working directory, such as the workspace's.
  plugins: { "@pandacss/dev/postcss": { cwd: import.meta.dirname } },
};
