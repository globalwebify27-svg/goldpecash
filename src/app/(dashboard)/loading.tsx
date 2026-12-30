import { Loader2 } from "lucide-react";

export default function DashboardLoading() {
  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-4 w-72 rounded-lg bg-slate-100 dark:bg-slate-900 animate-pulse" />
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-primary">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading...
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="premium-card space-y-4">
            <div className="flex justify-between items-start">
              <div className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="w-14 h-6 rounded-lg bg-slate-100 dark:bg-slate-900 animate-pulse" />
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-24 rounded bg-slate-100 dark:bg-slate-900 animate-pulse" />
              <div className="h-8 w-32 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
            </div>
          </div>
        ))}
      </div>

      <div className="premium-card space-y-4">
        <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-slate-100 dark:bg-slate-900/60 animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}
