import { useState } from "react";
import { useNavigate } from "react-router";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  OUTLINE_BUTTON,
  PRIMARY_BUTTON,
  QUIET_BUTTON,
} from "@/features/deck/buttons";
import type { Space } from "@/features/spaces/space-schema";
import { cn } from "@/lib/utils";
import type { Invite } from "./sharing-schema";
import {
  useCreateInvite,
  useLeaveSpace,
  useMembers,
  useRemoveMember,
  useRevokeInvite,
} from "./use-sharing";

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** Who is in a shared space, and the owner's and members' controls over that. */
export function SpacePeople({ space }: { space: Space }) {
  if (!space.shared) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className={cn(OUTLINE_BUTTON, "bg-card text-card-foreground px-3.5")}
        >
          People
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>People in {space.name}</DialogTitle>
          <DialogDescription>
            Only the people you invite can see this space.
          </DialogDescription>
        </DialogHeader>
        <PeopleBody space={space} />
      </DialogContent>
    </Dialog>
  );
}

function PeopleBody({ space }: { space: Space }) {
  const isOwner = space.role === "owner";
  const members = useMembers(space.id);
  const remove = useRemoveMember(space.id);

  const sorted = [...(members.data ?? [])].sort(
    (a, b) =>
      Number(b.role === "owner") - Number(a.role === "owner") ||
      a.joinedAt.localeCompare(b.joinedAt),
  );

  return (
    <div className="flex flex-col gap-5">
      {members.isError ? (
        <p role="alert">Couldn't load the members. Try again.</p>
      ) : (
        <ul aria-label="Members" className="flex flex-col gap-2">
          {sorted.map((member) => (
            <li
              key={member.userId}
              className="bg-card border-line flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5"
            >
              <span>
                <b className="font-semibold">{member.name}</b>
                {member.role === "owner" && (
                  <small className="text-muted-foreground ml-2 text-sm">
                    Owner
                  </small>
                )}
              </span>
              {isOwner && member.role !== "owner" && (
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(member.userId)}
                  className={cn(QUIET_BUTTON, "px-3")}
                >
                  Remove {member.name}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <p role="alert">Couldn't remove them. Try again.</p>}
      {isOwner ? (
        <InviteLink spaceId={space.id} />
      ) : (
        <LeaveSpace space={space} />
      )}
    </div>
  );
}

function InviteLink({ spaceId }: { spaceId: string }) {
  const create = useCreateInvite();
  const revoke = useRevokeInvite();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  if (!invite) {
    return (
      <div>
        <button
          type="button"
          disabled={create.isPending}
          onClick={() =>
            create.mutate(spaceId, {
              onSuccess: (created) => {
                setCopied(null);
                setInvite(created);
              },
            })
          }
          className={PRIMARY_BUTTON}
        >
          Create invite link
        </button>
        {create.isError && (
          <p role="alert" className="mt-2">
            Couldn't create a link. Try again.
          </p>
        )}
      </div>
    );
  }

  const url = `${window.location.origin}/invite/${invite.token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="invite-link" className="text-sm font-semibold">
        Invite link
      </label>
      <input
        id="invite-link"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="border-border bg-card min-h-11 w-full rounded-lg border px-3 text-sm"
      />
      <p className="text-muted-foreground text-sm">
        This link works once and expires in 7 days, on{" "}
        {DATE.format(new Date(invite.expiresAt))}.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className={PRIMARY_BUTTON}>
          Copy link
        </button>
        <button
          type="button"
          disabled={revoke.isPending}
          onClick={() =>
            revoke.mutate(invite.inviteId, {
              onSuccess: () => setInvite(null),
            })
          }
          className={QUIET_BUTTON}
        >
          Cancel this link
        </button>
      </div>
      <p role="status" className="text-sm">
        {copied === "yes" && "Link copied"}
        {copied === "no" && "Couldn't copy. Select the link and copy it."}
      </p>
      {revoke.isError && (
        <p role="alert">Couldn't cancel the link. Try again.</p>
      )}
    </div>
  );
}

function LeaveSpace({ space }: { space: Space }) {
  const [confirming, setConfirming] = useState(false);
  const leave = useLeaveSpace(space.id);
  const navigate = useNavigate();

  if (!confirming) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={QUIET_BUTTON}
        >
          Leave space
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p>Leave {space.name}? Items you added stay in the space.</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={leave.isPending}
          onClick={() =>
            leave.mutate(undefined, { onSuccess: () => navigate("/") })
          }
          className={PRIMARY_BUTTON}
        >
          Leave {space.name}
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className={QUIET_BUTTON}
        >
          Stay
        </button>
      </div>
      {leave.isError && <p role="alert">Couldn't leave. Try again.</p>}
    </div>
  );
}
