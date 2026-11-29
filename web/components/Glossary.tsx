import { GLOSSARY } from "@/lib/terminology";

/** The full glossary, in the order a reader meets the terms. Each entry is an anchor for Term links. */
export function Glossary() {
  return (
    <dl className="grid gap-x-10 gap-y-5 md:grid-cols-2">
      {GLOSSARY.map((g) => (
        <div key={g.id} id={`term-${g.id}`} className="scroll-mt-24">
          <dt className="text-[16px] leading-6 font-medium text-text">{g.term}</dt>
          <dd className="text-[15px] leading-6 text-text-2">{g.definition}</dd>
        </div>
      ))}
    </dl>
  );
}
