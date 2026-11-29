import type { ReactNode } from "react";
import { glossaryEntry } from "@/lib/terminology";
import { Popover } from "./Popover";

/**
 * First use of a glossary term on a page: dotted underline that opens the plain definition.
 * The definition is in the markup, so it also works as a link to the glossary without JavaScript.
 */
export function Term({ id, children }: { id: string; children: ReactNode }) {
  const g = glossaryEntry(id);
  return (
    <Popover
      hover
      panelLabel={g.term}
      label={children}
      className="cursor-pointer text-inherit underline decoration-dotted decoration-[var(--rule-strong)] underline-offset-4 transition-colors duration-150 hover:text-text hover:decoration-fixed"
    >
      <span className="mb-1 block font-medium text-text">{g.term}</span>
      <span className="block">{g.definition}</span>
      <a href={`/#term-${g.id}`} className="mt-2 block text-[12px]">
        Glossary
      </a>
    </Popover>
  );
}
