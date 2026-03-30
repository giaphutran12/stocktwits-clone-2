import { AlertTriangle, ArrowUpRight, CircleOff } from "lucide-react";

const DEMO_URL = "https://www.youtube.com/watch?v=RAuHtLJ9Mco";

export function ShutdownBanner() {
  return (
    <section
      aria-label="Project shutdown notice"
      className="relative isolate overflow-hidden border-b border-rose-500/30 bg-gradient-to-r from-slate-950 via-rose-950 to-amber-950 text-white"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(251,113,133,0.22),_transparent_30%),radial-gradient(circle_at_bottom_right,_rgba(251,191,36,0.18),_transparent_35%)]" />

      <div className="relative mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-white/5 p-5 shadow-2xl shadow-black/20 backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-amber-300 ring-1 ring-white/10">
              <CircleOff className="h-6 w-6" />
            </div>

            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-white/80">
                <AlertTriangle className="h-3.5 w-3.5" />
                Archived project
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  Stolk is shut down.
                </h2>
                <p className="max-w-2xl text-sm leading-6 text-white/80 sm:text-base">
                  This side project was eating up database and hosting budget, so
                  I shut it down to stay within my limits. If you want to see
                  what it looked like, the demo video is still available.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <a
              href={DEMO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
            >
              Watch the demo video
              <ArrowUpRight className="h-4 w-4" />
            </a>

            <p className="max-w-xs break-all text-xs text-white/60">
              {DEMO_URL}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
