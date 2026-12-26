import { expect, test } from "vite-plus/test";
import { repositoryWith } from "./testing.ts";
import { verifyScript } from "./verify-scope.ts";

const component = "foundations/design-system/src/Button.tsx";

function branchFromMain() {
  const repository = repositoryWith(["app/main.ts", component]);
  repository.git("update-ref", "refs/remotes/origin/main", "HEAD");
  return repository;
}

test("a branch that can't affect stories leaves them out", () => {
  using repository = branchFromMain();
  repository.write("app/main.ts", "changed");
  repository.commit();
  expect(verifyScript(repository.path)).toBe("verify:without-stories");
});

test("a branch that changed a component in an earlier commit runs everything", () => {
  using repository = branchFromMain();
  repository.write(component, "changed");
  repository.commit();
  repository.write("app/main.ts", "changed");
  repository.commit();
  expect(verifyScript(repository.path)).toBe("verify:all");
});

test("a component changed on main since the branch began doesn't count", () => {
  using repository = branchFromMain();
  repository.git("checkout", "--quiet", "-b", "main-moved");
  repository.write(component, "changed on main");
  repository.commit();
  repository.git("update-ref", "refs/remotes/origin/main", "HEAD");
  repository.git("checkout", "--quiet", "-");
  repository.write("app/main.ts", "changed");
  repository.commit();
  expect(verifyScript(repository.path)).toBe("verify:without-stories");
});

test("a checkout that has no origin/main to compare with runs everything", () => {
  using repository = repositoryWith(["app/main.ts"]);
  expect(verifyScript(repository.path)).toBe("verify:all");
});
