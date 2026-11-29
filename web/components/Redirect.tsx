/** Moved page: React hoists these tags into <head>; the visible link covers browsers that ignore refresh. */
export function Redirect({ to, title }: { to: string; title: string }) {
  return (
    <>
      <meta httpEquiv="refresh" content={`0; url=${to}`} />
      <link rel="canonical" href={to} />
      <main className="col px-4 pt-16 md:px-0">
        <p className="text-[17px] leading-[28px] text-text-2">
          This page moved to <a href={to}>{title}</a>.
        </p>
      </main>
    </>
  );
}
