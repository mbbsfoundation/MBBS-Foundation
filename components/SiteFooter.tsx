"use client";

import { usePathname } from "next/navigation";
import { isIsolatedIapNominationRoute } from "@/lib/iap-als-bls/routeIsolation";

export default function SiteFooter() {
  const pathname = usePathname();
  if (isIsolatedIapNominationRoute(pathname)) {
    return null;
  }

  return (
    <footer className="border-t bg-slate-50 print:hidden">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <p className="text-lg font-semibold">MBBS Foundation</p>
            <p className="mt-2 text-sm text-slate-600">
              More than a book. A companion in medicine.
            </p>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
              Explore
            </p>
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              <p><a href="/mbbs-foundation/learn">Online Learning</a></p>
              <p><a href="/about">About</a></p>
              <p><a href="/book">Book</a></p>
              <p><a href="/resources">Resources</a></p>
              <p><a href="/contact">Contact</a></p>
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
              Connect
            </p>
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              <p>
                <a href="mailto:admin@mbbsfoundation.com">
                  admin@mbbsfoundation.com
                </a>
              </p>
              <p>
                <a
                  href="https://www.amazon.in/dp/B0GTZFSP17?&tag=notionpcom-21"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Buy on Amazon
                </a>
              </p>
              <p>
                <a
                  href="https://www.flipkart.com/mbbs-foundation/p/itm36fc9614bbf64?pid=9798903921355&affid=editornoti&affid=editornoti"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Buy on Flipkart
                </a>
              </p>
              <p>
                <a
                  href="https://notionpress.com/author/1356076"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Buy on Notion Press
                </a>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-200/70 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="space-y-1">
            <p>© 2026 MBBS Foundation™. All rights reserved.</p>
            <p className="text-[11px] text-slate-400">MBBS Foundation™ is a trademark-applied brand.</p>
          </div>
          <div>
            <a
              href="/admin"
              className="text-[11px] text-slate-400 hover:text-slate-600 transition"
              title="Master Admin Portal"
            >
              Admin Portal
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

