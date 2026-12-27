import Link from "next/link";

/**
 * The 404 that ships everywhere — including inside the Docker image, where it is one of
 * only two pages and used to be Next's stock white card under a white-on-white header
 * (it read as the app having crashed). Night ground, no chrome dependencies; the way
 * back differs per edition: the image's only page is the studio.
 */
const BUNDLED = process.env.NEXT_PUBLIC_MEL_BUNDLED === "1";

export default function NotFound() {
  return (
    <main data-nav-theme="dark" className="flex min-h-dvh flex-col items-center justify-center bg-night px-6 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/55">404</p>
      <h1 className="mt-4 text-2xl text-white">No page here.</h1>
      <Link
        href={BUNDLED ? "/studio" : "/"}
        className="mt-6 font-mono text-[12px] uppercase tracking-[0.12em] text-white/70 underline underline-offset-4 transition hover:text-white"
      >
        {BUNDLED ? "Back to the studio" : "Back to the homepage"}
      </Link>
    </main>
  );
}
