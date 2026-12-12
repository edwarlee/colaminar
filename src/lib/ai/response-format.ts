import type { JSONValue } from "ai";
import { z } from "zod";

// Qwen can echo a literal JSON Schema in the prompt. Give it to the API instead.
export function responseFormat(schema: z.ZodType) {
  const shape = z.toJSONSchema(schema, {
    override({ jsonSchema: node }) {
      // Zod emits finite Memory records as dictionaries. Strict decoders need
      // the actual required student and concept keys as object properties.
      if (
        node.propertyNames &&
        node.required &&
        typeof node.additionalProperties === "object"
      ) {
        const value = node.additionalProperties;
        node.properties = Object.fromEntries(
          node.required.map((key) => [key, value]),
        );
        node.additionalProperties = false;
        delete node.propertyNames;
      }
    },
  });
  delete shape.$schema;
  return {
    native: {
      type: "json_schema",
      json_schema: {
        name: "study_response",
        strict: true,
        schema: shape as JSONValue,
      },
    },
    // Some models reject response_format or ignore it. Keep the retry independent
    // of native decoding and describe the fields without an example to copy.
    retryGuide: "\nFill these fields with actual values: " + describe(shape),
  };
}

function describe(node: z.core.JSONSchema.JSONSchema | boolean): string {
  if (typeof node === "boolean") return "value";
  if (node.enum)
    return node.enum.map((value) => JSON.stringify(value)).join(" or ");
  if (node.anyOf) return node.anyOf.map(describe).join(" or ");
  if (node.properties) {
    return (
      "{ " +
      Object.entries(node.properties)
        .map(
          ([name, value]) =>
            name +
            (node.required?.includes(name) ? "" : "?") +
            ": " +
            describe(value),
        )
        .join(", ") +
      " }"
    );
  }
  if (node.type === "array" && node.items && !Array.isArray(node.items))
    return "array of " + describe(node.items);
  return Array.isArray(node.type)
    ? node.type.join(" or ")
    : (node.type ?? "value");
}
