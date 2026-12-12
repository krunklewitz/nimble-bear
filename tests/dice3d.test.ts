// Lab 3D dice (user request 2026-12-11): every die size has the right number of flat faces, and the rotation it ends
// on turns the face carrying the rolled number towards the viewer, upright. Geometry only (no WebGL in tests).
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { landingMs, landingOf, TUMBLE_3D_MS } from "../src/ui/dice3d";

describe("3D dice land on the rolled face", () => {
  for (const sides of [4, 6, 8, 10, 12, 20]) {
    it(`d${sides}: ${sides} faces, and every value lands facing the viewer`, () => {
      for (let value = 1; value <= sides; value++) {
        const { faces, landing, rotation } = landingOf({ sides, value });
        expect(faces).toHaveLength(sides);
        expect(landing.normal.clone().applyQuaternion(rotation).z).toBeCloseTo(1, 5);
        // Upright: the face's "up" ends up as the screen's up.
        expect(landing.v.clone().applyQuaternion(rotation).y).toBeCloseTo(1, 5);
      }
      // Each value lands on a different face.
      const used = new Set(Array.from({ length: sides }, (_, i) => landingOf({ sides, value: i + 1 }).landing.normal.toArray().map((x) => x.toFixed(3)).join()));
      expect(used.size).toBe(sides);
    });
  }

  it("a size with no die of its own (d3, d100) still lands on a face", () => {
    for (const d of [{ sides: 3, value: 2 }, { sides: 100, value: 73 }]) {
      const { landing, rotation } = landingOf(d);
      expect(landing.normal.clone().applyQuaternion(rotation).z).toBeCloseTo(1, 5);
    }
  });

  it("the d10's kite faces are flat", () => {
    const { faces } = landingOf({ sides: 10, value: 1 });
    for (const f of faces) for (const t of f.triangles) for (const p of t) expect(new THREE.Vector3().subVectors(p, f.centre).dot(f.normal)).toBeCloseTo(0, 5);
  });

  it("the total waits for the last die: landing time grows with the dice, up to 850 ms (audit 2026-12-11)", () => {
    expect(landingMs(1)).toBe(TUMBLE_3D_MS);
    expect(landingMs(2)).toBe(TUMBLE_3D_MS + 45);
    expect(landingMs(4)).toBe(TUMBLE_3D_MS + 135);
    expect(landingMs(12)).toBeCloseTo(TUMBLE_3D_MS + 150);
  });
});
