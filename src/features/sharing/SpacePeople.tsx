import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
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
import { nameOrFallback } from "./display-name";
import { focusMainOnceSettled } from "./focus-main";
import type { Invite, Member } from "./sharing-schema";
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
  const isOwner = space.role === "owner";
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
            {isOwner
              ? "Only the people you invite can see this space."
              : "Everyone who can see this space."}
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
  const listRef = useRef<HTMLUListElement>(null);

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
        <ul
          ref={listRef}
          tabIndex={-1}
          aria-label="Members"
          className="flex flex-col gap-2 outline-none"
        >
          {sorted.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              space={space}
              canRemove={isOwner && member.role !== "owner"}
              listRef={listRef}
            />
          ))}
        </ul>
      )}
      {isOwner ? (
        <InviteLink spaceId={space.id} />
      ) : (
        <LeaveSpace space={space} />
      )}
    </div>
  );
}

function MemberRow({
  member,
  space,
  canRemove,
  listRef,
}: {
  member: Member;
  space: Space;
  canRemove: boolean;
  listRef: RefObject<HTMLUListElement | null>;
}) {
  const remove = useRemoveMember(space.id);
  const [confirming, setConfirming] = useState(false);
  const removeRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const named = member.name.trim() !== "";
  const who = named ? member.name : "this member";

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  useEffect(() => {
    if (returnFocus.current && !confirming) {
      removeRef.current?.focus();
      returnFocus.current = false;
    }
  }, [confirming]);

  return (
    <li className="bg-card border-line flex flex-col gap-2 rounded-2xl border px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span>
          <b className="font-semibold">
            {nameOrFallback(member.name, "A member")}
          </b>
          {member.role === "owner" && (
            <small className="text-muted-foreground ml-2 text-sm">Owner</small>
          )}
        </span>
        {canRemove && !confirming && (
          <button
            ref={removeRef}
            type="button"
            onClick={() => setConfirming(true)}
            className={cn(QUIET_BUTTON, "px-3")}
          >
            Remove {who}
          </button>
        )}
      </div>
      {canRemove && confirming && (
        <div className="flex flex-col gap-2">
          <p>
            Remove {who} from {space.name}? Items they added stay.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              ref={confirmRef}
              type="button"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(member.userId, {
                  // The row goes away, so hand focus to the list that stays.
                  onSuccess: () => listRef.current?.focus(),
                })
              }
              className={PRIMARY_BUTTON}
            >
              Yes, remove {who}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                returnFocus.current = true;
              }}
              className={QUIET_BUTTON}
            >
              Keep
            </button>
          </div>
          {remove.isError && (
            <p role="alert">Couldn't remove them. Try again.</p>
          )}
        </div>
      )}
    </li>
  );
}

function InviteLink({ spaceId }: { spaceId: string }) {
  const create = useCreateInvite();
  const revoke = useRevokeInvite();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  // The button that was pressed is replaced, so focus goes where the next step is.
  useEffect(() => {
    if (invite) inputRef.current?.focus();
  }, [invite]);

  useEffect(() => {
    if (returnFocus.current && !invite) {
      createRef.current?.focus();
      returnFocus.current = false;
    }
  }, [invite]);

  if (!invite) {
    return (
      <div>
        <button
          ref={createRef}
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
        ref={inputRef}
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
              onSuccess: () => {
                setInvite(null);
                returnFocus.current = true;
              },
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
  const leaveRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  useEffect(() => {
    if (returnFocus.current && !confirming) {
      leaveRef.current?.focus();
      returnFocus.current = false;
    }
  }, [confirming]);

  function onLeft() {
    navigate("/");
    // The dialog and its trigger are gone, so start again at the new page's main area.
    focusMainOnceSettled();
  }

  if (!confirming) {
    return (
      <div>
        <button
          ref={leaveRef}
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
          ref={confirmRef}
          type="button"
          disabled={leave.isPending}
          onClick={() => leave.mutate(undefined, { onSuccess: onLeft })}
          className={PRIMARY_BUTTON}
        >
          Leave {space.name}
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            returnFocus.current = true;
          }}
          className={QUIET_BUTTON}
        >
          Stay
        </button>
      </div>
      {leave.isError && <p role="alert">Couldn't leave. Try again.</p>}
    </div>
  );
}
