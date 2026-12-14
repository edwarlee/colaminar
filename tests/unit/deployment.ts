import { strict as assert } from "node:assert";
import test from "node:test";
import { deploymentLabel } from "@/lib/config/server";

test("footer distinguishes production, staging and other previews", () => {
  assert.equal(deploymentLabel("production", "main"), "Production");
  assert.equal(deploymentLabel("production", "staging"), "Production");
  assert.equal(deploymentLabel("preview", "staging"), "Staging");
  assert.equal(deploymentLabel("staging", "feature"), "Staging");
  assert.equal(deploymentLabel("preview", "feature"), "Preview");
  assert.equal(deploymentLabel("", "staging"), "Local");
});
