import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { PRIMARY_BUTTON, QUIET_BUTTON } from "@/features/deck/buttons";
import { useSpaces } from "@/features/spaces/use-spaces";
import { usePageTitle } from "@/lib/use-page-title";
import { nameOrFallback } from "./display-name";
import { AlreadyMemberError, InvalidInviteError } from "./sharing-repository";
import { InviteTokenSchema } from "./sharing-schema";
import { useAcceptInvite, useInvitePreview } from "./use-sharing";

const INVALID_MESSAGE = new InvalidInviteError().message;
const HEADING = "font-heading text-title-sm font-normal outline-none";

function BackLink() {
  return (
    <p className="mt-4">
      <Link to="/" className="text-link underline">
        Back to my spaces
      </Link>
    </p>
  );
}

function AlreadyIn({
  spaceName,
  spaceId,
  onDifferentSpace,
}: {
  spaceName: string;
  spaceId: string | null;
  onDifferentSpace?: () => void;
}) {
  return (
    <div>
      <h1 className={HEADING}>You're already in {spaceName}</h1>
      {spaceId && (
        <p className="mt-3">
          <Link to={`/s/${spaceId}`} className={PRIMARY_BUTTON}>
            Open {spaceName}
          </Link>
        </p>
      )}
      {onDifferentSpace && (
        <p className="mt-3">
          <button
            type="button"
            onClick={onDifferentSpace}
            className={QUIET_BUTTON}
          >
            This is a different space
          </button>
        </p>
      )}
      <BackLink />
    </div>
  );
}

/** Shows where an invite link leads, then joins the space. Sits behind RequireAuth. */
export function InvitePage() {
  usePageTitle("Join a space");
  const parsed = InviteTokenSchema.safeParse(useParams().token);
  const token = parsed.success ? parsed.data : null;
  const preview = useInvitePreview(token);
  const spaces = useSpaces();
  const accept = useAcceptInvite();
  const joinedHeading = useRef<HTMLHeadingElement>(null);
  // preview_invite doesn't say which space it is, so a same-named space can be a different one.
  const [differentSpace, setDifferentSpace] = useState(false);

  const joined = accept.isSuccess && preview.data;
  useEffect(() => {
    if (joined) joinedHeading.current?.focus();
  }, [joined]);

  if (joined) {
    return (
      <div>
        <h1 ref={joinedHeading} tabIndex={-1} className={HEADING}>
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

  if (preview.isSuccess && accept.error instanceof AlreadyMemberError) {
    const { spaceId } = accept.error;
    return (
      <AlreadyIn
        spaceName={preview.data.spaceName}
        spaceId={spaces.data?.some((s) => s.id === spaceId) ? spaceId : null}
      />
    );
  }

  if (token === null || preview.isError || accept.isError) {
    const reason = accept.error ?? preview.error;
    return (
      <div>
        <h1 className={HEADING}>This invite didn't work</h1>
        <p role="alert" className="mt-2">
          {token === null || reason instanceof InvalidInviteError
            ? INVALID_MESSAGE
            : "Couldn't check this invite. Try again."}
        </p>
        <BackLink />
      </div>
    );
  }

  // Wait for the spaces too, so "Join" never shows for a space the visitor is already in.
  if (preview.isPending || (preview.isSuccess && spaces.isPending))
    return (
      <p role="status" className="text-muted-foreground">
        Checking your invite…
      </p>
    );

  const { spaceName, ownerName } = preview.data;
  const already = differentSpace
    ? undefined
    : spaces.data?.find((s) => s.shared && s.name === spaceName);

  if (already) {
    return (
      <AlreadyIn
        spaceName={spaceName}
        spaceId={already.id}
        onDifferentSpace={() => setDifferentSpace(true)}
      />
    );
  }

  return (
    <div>
      <h1 className={HEADING}>Join {spaceName}</h1>
      <p className="mt-2">
        {nameOrFallback(ownerName, "The owner")} invited you to this space.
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
