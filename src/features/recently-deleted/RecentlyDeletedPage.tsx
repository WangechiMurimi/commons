import { usePageTitle } from "@/lib/use-page-title";

// TODO(LIFE-4): list deleted items with days left and a restore action.
export function RecentlyDeletedPage() {
  usePageTitle("Recently Deleted");
  return (
    <div className="space-y-6">
      <h1 className="font-heading text-title-sm md:text-title font-extrabold">
        Recently Deleted
      </h1>
      <div className="border-border rounded-2xl border border-dashed px-6 py-12 text-center">
        <p className="text-lg font-semibold">Nothing here</p>
        <p className="text-muted-foreground mx-auto mt-2 max-w-sm text-sm leading-relaxed">
          Items you finish, release or let expire wait here for 30 days before
          they are deleted for good.
        </p>
      </div>
    </div>
  );
}
