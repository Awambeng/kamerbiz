import assert from "node:assert/strict";
import test from "node:test";
import { validateProofImage } from "./proofImage.mjs";

test("proof validation accepts only matching raster signatures", async () => {
  for (const [type, bytes] of [
    ["image/png", [137, 80, 78, 71, 13, 10, 26, 10]],
    ["image/jpeg", [255, 216, 255, 0]],
    ["image/webp", [82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]],
  ])
    await assert.doesNotReject(
      validateProofImage(new File([new Uint8Array(bytes)], "proof", { type })),
    );
});
test("proof validation rejects active markup, mismatched types and truncated headers", async () => {
  for (const file of [
    new File(["<html><script>alert(1)</script></html>"], "proof.png", { type: "image/png" }),
    new File(['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'], "proof.png", {
      type: "image/png",
    }),
    new File([new Uint8Array([255, 216, 255])], "proof.png", { type: "image/png" }),
    new File([new Uint8Array([137, 80, 78])], "proof.png", { type: "image/png" }),
  ])
    await assert.rejects(validateProofImage(file));
});
test("proof validation rejects empty and oversized files", async () => {
  for (const bytes of [new Uint8Array(), new Uint8Array(2097153)])
    await assert.rejects(validateProofImage(new File([bytes], "proof.png", { type: "image/png" })));
});
