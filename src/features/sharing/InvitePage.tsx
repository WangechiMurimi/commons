import { Link, useParams } from "react-router";
import { PRIMARY_BUTTON } from "@/features/deck/buttons";
import { usePageTitle } from "@/lib/use-page-title";
import { InvalidInviteError } from "./sharing-repository";
import { useAcceptInvite, useInvitePreview } from "./use-sharing";

const INVALID_MESSAGE = new InvalidInviteError().message;

function BackLink() {
  return (
    <p className="mt-4">
      <Link to="/" className="text-link underline">
        Back to my spaces
      </Link>
    </p>
  );
}

/** Shows where an invite link leads, then joins the space. Sits behind RequireAuth. */
export function InvitePage() {
  usePageTitle("Join a space");
  const { token = "" } = useParams();
  const preview = useInvitePreview(token);
  const accept = useAcceptInvite();

  if (accept.isSuccess && preview.data) {
    return (
      <div role="status">
        <h1 className="font-heading text-title-sm font-normal">
          You've joined {preview.data.spaceName}
        </h1>
        <p className="mt-3">
          <Link to={`/s/${accept.data}`} className={PRIMARY_BUTTON}>
            Open {preview.data.spaceName}
          </Link>
        </p>
      </div>
    );
  }

  if (preview.isPending)
    return (
      <p role="status" className="text-muted-foreground">
        Checking your invite…
      </p>
    );

  if (preview.isError || accept.isError) {
    const reason = accept.error ?? preview.error;
    return (
      <div>
        <h1 className="font-heading text-title-sm font-normal">
          This invite didn't work
        </h1>
        <p role="alert" className="mt-2">
          {reason instanceof InvalidInviteError
            ? INVALID_MESSAGE
            : "Couldn't check this invite. Try again."}
        </p>
        <BackLink />
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-heading text-title-sm font-normal">
        Join {preview.data.spaceName}
      </h1>
      <p className="mt-2">
        {preview.data.ownerName} invited you to this space.
      </p>
      <button
        type="button"
        disabled={accept.isPending}
        onClick={() => accept.mutate(token)}
        className={`${PRIMARY_BUTTON} mt-4`}
      >
        Join space
      </button>
      <BackLink />
    </div>
  );
}
