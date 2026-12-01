import { describe, expect, it } from "vitest";
import { RECIPES, hasMotion, recipeFor } from "./recipes";

describe("recipes", () => {
  it("covers every event in the v1.2 catalogue", () => {
    expect(Object.keys(RECIPES)).toHaveLength(23);
  });

  it("animates transform and opacity only", () => {
    for (const recipe of Object.values(RECIPES)) {
      expect(recipe.properties.length).toBeGreaterThanOrEqual(0);
      for (const property of recipe.properties) {
        expect(["transform", "opacity"]).toContain(property);
      }
    }
  });

  it("maps the signature events to their recipes", () => {
    expect(recipeFor("compare").kind).toBe("lift");
    expect(recipeFor("compare").liftPx).toBe(6);
    expect(recipeFor("swap").kind).toBe("arc");
    expect(recipeFor("swap").arc.amplitude).toBeGreaterThan(0);
    expect(recipeFor("visit").kind).toBe("pulse");
    expect(recipeFor("set_next").kind).toBe("reassign");
    expect(hasMotion(recipeFor("checkpoint"))).toBe(false);
  });
});
