import type { MDXComponents } from "mdx/types";
import { Num } from "@/components/Num";
import { Named } from "@/components/Named";
import { Term } from "@/components/Term";
import { TypeChip } from "@/components/TypeChip";

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return { Num, Named, Term, TypeChip, ...components };
}
