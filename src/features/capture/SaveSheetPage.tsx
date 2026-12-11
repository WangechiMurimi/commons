import { usePageTitle } from "@/lib/use-page-title";

// TODO(#92): replaced by the SaveSheet.dc.html screen.
export function SaveSheetPage() {
  usePageTitle("Save a link");
  return (
    <h1 className="font-heading text-title-sm font-normal">Save a link</h1>
  );
}
