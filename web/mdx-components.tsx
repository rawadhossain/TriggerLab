import type { MDXComponents } from "mdx/types";
import { Num } from "@/components/Num";
import { TypeChip } from "@/components/TypeChip";

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return { Num, TypeChip, ...components };
}
