import { Skeleton } from "@/components/ui/skeleton";

export default function ConnectLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Chargement de Connect">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="hidden space-y-3 lg:block">
          <div className="rounded-xl border p-4">
            <Skeleton className="mb-4 h-5 w-32" />
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="mb-3 flex items-center gap-3">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </aside>

        <section className="min-w-0 rounded-xl border">
          <div className="flex items-center justify-between border-b p-4">
            <div className="space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="size-9 rounded-lg" />
          </div>

          <div className="space-y-5 p-4 sm:p-6">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className={`flex gap-3 ${index % 2 ? "justify-end" : "justify-start"}`}>
                {index % 2 === 0 ? <Skeleton className="size-9 shrink-0 rounded-full" /> : null}
                <div className="max-w-[78%] space-y-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className={`h-16 rounded-2xl ${index % 2 ? "w-56" : "w-72 max-w-full"}`} />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t p-3 sm:p-4">
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </section>
      </div>
      <span className="sr-only">Chargement de vos espaces et messages…</span>
    </div>
  );
}
