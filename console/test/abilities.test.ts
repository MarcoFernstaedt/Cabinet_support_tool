import test from "node:test";
import assert from "node:assert/strict";
import { ABILITIES, grantsOf, scopesOf, scopeText } from "../src/lib/abilities.ts";

test("grants read as one scope per ability, and a scope writes back as the same grants", () => {
  const grants = [{ ability: "runRollouts" as const, clientId: "b" }, { ability: "runRollouts" as const, clientId: "a" }, { ability: "sendPackages" as const, clientId: null }];
  const scopes = scopesOf(grants);
  assert.deepEqual(scopes.runRollouts, { kind: "clients", ids: ["a", "b"] });
  assert.deepEqual(scopes.sendPackages, { kind: "all" });
  assert.deepEqual(scopes.runSqlChanges, { kind: "none" });
  assert.deepEqual(grantsOf(scopes), [{ ability: "runRollouts", clientId: "a" }, { ability: "runRollouts", clientId: "b" }, { ability: "sendPackages", clientId: null }]);
  assert.equal(Object.keys(scopes).length, ABILITIES.length);
});

test("a grant for every client wins over client grants, and a scope says what it covers in words", () => {
  const scopes = scopesOf([{ ability: "runRollouts", clientId: "a" }, { ability: "runRollouts", clientId: null }]);
  assert.deepEqual(scopes.runRollouts, { kind: "all" });
  const name = (id: string) => ({ a: "Acme Health", b: "Bayview" } as Record<string, string>)[id] ?? id;
  assert.equal(scopeText({ kind: "clients", ids: ["b", "a"] }, name), "Acme Health, Bayview");
  assert.equal(scopeText({ kind: "all" }, name), "Every client");
  assert.equal(scopeText({ kind: "none" }, name), "Not granted");
});
