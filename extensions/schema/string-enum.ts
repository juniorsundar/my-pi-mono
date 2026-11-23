// A string enum tool-parameter schema built with TypeBox, for use inside `Type.Object`.
//
// pi-ai's own StringEnum returns a pi-schema `Schema`, whose type turns to `unknown` inside a TypeBox
// object. pi gives extensions running inside it a TypeBox StringEnum (pi-coding-agent's
// pi-ai-extension-view), but nothing exports that one, so typechecks and tests here would see pi-ai's.
// This is the same function. The JSON is `{ type: "string", enum: [...] }`, not anyOf/const, which
// Google's API and some other providers need.
//
// Not an extension: this folder has no index.ts.

import { Type, type TUnsafe } from "typebox";

export function StringEnum<T extends readonly string[]>(
  values: T,
  options?: { description?: string; default?: T[number] },
): TUnsafe<T[number]> {
  return Type.Unsafe<T[number]>({
    type: "string",
    enum: values,
    ...(options?.description && { description: options.description }),
    ...(options?.default && { default: options.default }),
  });
}
