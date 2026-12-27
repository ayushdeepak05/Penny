export function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Loading dashboard">
      {/* Header mesh skeleton */}
      <div className="rounded-3xl border border-[#12102B]/10 p-6 sm:p-7 space-y-3">
        <div className="penny-skeleton h-3.5 w-24 rounded-full" />
        <div className="penny-skeleton h-9 w-64 rounded-xl" />
        <div className="penny-skeleton h-4 w-44 rounded-lg" />
      </div>

      {/* Bento KPI row */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="penny-skeleton h-44 rounded-2xl lg:col-span-6" />
        <div className="penny-skeleton h-44 rounded-2xl lg:col-span-3" />
        <div className="penny-skeleton h-44 rounded-2xl lg:col-span-3" />
      </div>

      {/* Photo Goal Cards */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-[#12102B]/10 bg-white">
            <div className="penny-skeleton h-44 w-full" />
            <div className="p-5 space-y-3">
              <div className="penny-skeleton h-5 w-40 rounded-lg" />
              <div className="penny-skeleton h-3.5 w-28 rounded-lg" />
              <div className="penny-skeleton h-2 w-full rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GroupRoomSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading savings room">
      <div className="flex items-center justify-between">
        <div className="penny-skeleton h-8 w-28 rounded-lg" />
        <div className="penny-skeleton h-8 w-24 rounded-lg" />
      </div>
      <div className="penny-skeleton h-52 w-full rounded-2xl sm:h-60" />
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="penny-skeleton h-48 rounded-2xl lg:col-span-7" />
        <div className="penny-skeleton h-48 rounded-2xl lg:col-span-5" />
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="penny-skeleton h-64 rounded-2xl lg:col-span-8" />
        <div className="penny-skeleton h-64 rounded-2xl lg:col-span-4" />
      </div>
    </div>
  );
}
