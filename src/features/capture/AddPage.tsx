import { usePageTitle } from "@/lib/use-page-title";

// TODO(CAP-3, CAP-4): paste a link, pick a space and add an optional note.
export function AddPage() {
  usePageTitle("Add to Commons");
  return (
    <div className="space-y-6">
      <h1 className="font-heading text-title-sm md:text-title font-extrabold">
        Add to Commons
      </h1>
      <p className="text-muted-foreground max-w-prose">
        Saving a link is not available yet.
      </p>
    </div>
  );
}
