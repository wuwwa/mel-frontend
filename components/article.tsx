import type { ReactNode } from "react";
import Link from "next/link";
import { site } from "@/lib/content";

/** Light long-form article shell shared by the blog posts. */
export function Article({ children }: { children: ReactNode }) {
  return (
    <section data-nav-theme="light" className="bg-white pb-24 pt-40 text-night">
      <article className="mx-auto max-w-[745px] px-6">{children}</article>
    </section>
  );
}

/** Breadcrumb + serif title + date + hero image. */
export function ArticleHeader({ title, date, hero }: { title: string; date: string; hero: string }) {
  return (
    <header>
      <p className="font-mono text-[11px] uppercase tracking-wide text-ash">
        <Link href={site.blog.href} className="transition-colors hover:text-night">{site.blog.label}</Link>
        <span className="mx-2 text-black/30">/</span>
        <a href={site.blog.categoryHref} className="transition-colors hover:text-night">{site.blog.category}</a>
      </p>
      <h1 className="h-serif mt-6 text-balance text-[clamp(2.2rem,4.6vw,3.4rem)]">{title}</h1>
      <p className="mt-6 font-mono text-[11px] uppercase tracking-wide text-ash">{date}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={hero} alt={title} loading="lazy" className="mt-10 w-full rounded-2xl border border-black/10" />
    </header>
  );
}

/** Standfirst paragraph under the hero. */
export function Lead({ children }: { children: ReactNode }) {
  return <p className="font-article mt-10 text-[21px] leading-relaxed">{children}</p>;
}

export function P({ children }: { children: ReactNode }) {
  return <p className="font-article mt-5 text-[17px] leading-relaxed">{children}</p>;
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="h-serif mt-16 text-balance text-[clamp(1.6rem,2.8vw,2.2rem)]">{children}</h2>;
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="mt-10 text-[19px] font-medium tracking-tight">{children}</h3>;
}

export function UL({ children }: { children: ReactNode }) {
  return <ul className="font-article mt-6 list-disc space-y-3 pl-5 text-[17px] leading-relaxed">{children}</ul>;
}

export function OL({ children }: { children: ReactNode }) {
  return <ol className="font-article mt-6 list-decimal space-y-3 pl-5 text-[17px] leading-relaxed">{children}</ol>;
}

/** Orange-rule callout, used for pull-quotes and definition blocks. */
export function Quote({ children }: { children: ReactNode }) {
  return <blockquote className="mt-8 border-l-2 border-ember pl-5 italic">{children}</blockquote>;
}

/** Markdown table rendered as a real table. First column is emphasized. */
export function Tbl({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-[14px] leading-relaxed">
        <thead>
          <tr className="border-b border-black/15">
            {head.map((h) => (
              <th key={h} className="py-2.5 pr-4 align-top font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-b border-black/10">
              {cells.map((c, j) => (
                <td key={j} className={`py-2.5 pr-4 align-top ${j === 0 ? "font-medium text-night" : "text-ash"}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
