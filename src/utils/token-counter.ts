import { getEncoding } from "js-tiktoken";

const encoder = getEncoding("o200k_base");

export function countTokens(text: string): number {
  return encoder.encode(text).length;
}