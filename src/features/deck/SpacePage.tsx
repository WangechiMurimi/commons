import { Link, useParams } from "react-router";
import { Workspace } from "@/features/shell/AppShell";
import { useSpaces } from "@/features/spaces/use-spaces";
import { usePageTitle } from "@/lib/use-page-title";

export function SpacePage() {
  const { spaceId } = useParams();
  const spaces = useSpaces();
  const space = spaces.data?.find((s) => s.id === spaceId);
  usePageTitle(space?.name ?? "Space");

  if (spaces.isSuccess && !space) {
    return (
      <Workspace>
        <h1 className="font-heading text-title-sm font-normal">
          Space not found
        </h1>
        <p className="mt-2">
          <Link to="/" className="text-link underline">
            Back to my spaces
          </Link>
        </p>
      </Workspace>
    );
  }

  return (
    <Workspace>
      <Link to="/" className="text-link mb-2 md:hidden">
        ← Spaces
      </Link>
      <h1 className="font-heading text-title-sm font-normal">{space?.name}</h1>
    </Workspace>
  );
}
