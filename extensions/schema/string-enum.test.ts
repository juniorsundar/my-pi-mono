import { describe, expect, it } from "vitest";
import { StringEnum } from "./string-enum.js";

describe("StringEnum", () => {
  it("is a plain string enum, the JSON Schema shape providers without anyOf/const support accept", () => {
    expect(StringEnum(["on", "off"] as const)).toMatchObject({ type: "string", enum: ["on", "off"] });
  });

  it("carries a description and a default when given, and nothing extra when not", () => {
    expect(StringEnum(["a", "b"] as const, { description: "Pick one", default: "b" })).toMatchObject({
      type: "string",
      enum: ["a", "b"],
      description: "Pick one",
      default: "b",
    });
    const plain = StringEnum(["a"] as const) as Record<string, unknown>;
    expect("description" in plain || "default" in plain).toBe(false);
  });
});
