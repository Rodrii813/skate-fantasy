import Link from "next/link";
import { getT } from "@/lib/scoresT";
import type { Metadata } from "next";
import { Suspense } from "react";
import ReportError from "./_components/ReportError";

export const metadata: Metadata = {
  title: { default: "Rollart Scores", template: "%s · Rollart Scores" },
};

export default function ScoresLayout({ children }: { children: React.ReactNode }) {
  const t = getT();
  return (
    <div className="min-h-screen text-ice-50 px-3 py-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/10 pb-3 sm:gap-x-6 sm:pb-4">
          <Link href="/scores" className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            Rollart <span className="text-gold">Scores</span>
          </Link>
          <Link href="/scores/j" className="text-[13px] text-accent hover:underline sm:text-sm">
            {t("nav_judges")}
          </Link>
          <Link href="/scores/top" className="text-[13px] text-accent hover:underline sm:text-sm">
            {t("nav_rankings")}
          </Link>
          <Link href="/scores/records" className="text-[13px] text-accent hover:underline sm:text-sm">
            {t("nav_records")}
          </Link>
          <Link href="/scores/compare" className="text-[13px] text-accent hover:underline sm:text-sm">
            {t("nav_compare")}
          </Link>
          <Link href="/scores/novedades" className="text-[13px] text-accent hover:underline sm:text-sm">
            {t("nav_news")}
          </Link>
          <form action="/scores" className="order-last w-full sm:order-none sm:w-auto sm:min-w-[220px] sm:max-w-md sm:flex-1">
            <input
              type="text"
              name="q"
              placeholder={t("search_ph")}
              className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </form>
        </div>
        {children}
        <p className="border-t border-white/10 pt-3 text-[11px] leading-relaxed text-ice-100/40">{t("src_credit")}</p>
        <Suspense fallback={null}>
          <ReportError
            labels={{
              link: t("report_link"),
              title: t("report_title"),
              hint: t("report_hint"),
              message: t("report_message"),
              email: t("report_email"),
              send: t("report_send"),
              sending: t("report_sending"),
              cancel: t("report_cancel"),
              sent: t("report_sent"),
              error: t("report_error"),
            }}
          />
        </Suspense>
      </div>
    </div>
  );
}
