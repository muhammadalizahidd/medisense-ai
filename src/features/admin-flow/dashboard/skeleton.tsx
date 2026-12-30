const block = "animate-pulse rounded-card bg-sunken motion-reduce:animate-none";

/** The Dashboard's shape while the workflow loads. */
export function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className={`h-14 w-80 ${block}`} />
      <div className={`h-18 ${block}`} />
      <div className={`h-16 ${block}`} />
      <div className={`h-26 ${block}`} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_25.5rem]">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className={`h-130 ${block}`} />
          <div className={`h-130 ${block}`} />
          <div className={`h-100 lg:col-span-2 ${block}`} />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`h-100 ${block}`} />
          ))}
        </div>
        <div className="space-y-4">
          <div className={`h-90 ${block}`} />
          <div className={`h-120 ${block}`} />
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <div className={`h-18 w-80 ${block}`} />
      <div className={`h-16 ${block}`} />
      <div className={`h-120 ${block}`} />
    </div>
  );
}
