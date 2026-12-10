# Commons — Product Requirements

## Purpose

Commons is a read-later web app for content from across the social web. Users send links to Commons as they browse other platforms, sort them into their own spaces, and work through them in a finite card deck. Commons stores links and user notes, never the content itself.

It addresses one problem: saved content is scattered across each platform's own save features, and returning to it means returning to the feed that interrupted the user. Saved items pile up with no end and are rarely revisited.

## Goals

- Let users save content from any platform at the moment of browsing.
- Let users, not an algorithm, decide what enters their feed and where it goes.
- Make saved content get worked through: each item is consumed, kept on purpose, or released.
- Let users keep a space together with people they invite.

## Non-goals

- **Social features:** no timelines, followers, public profiles, likes or discovery of other users' spaces.
- **Content hosting:** Commons stores links, metadata and user notes only.
- **Native apps:** Commons is a web app.
- **Archiving:** items expire by default.

## Glossary

| Term              | Meaning                                                                           |
| ----------------- | --------------------------------------------------------------------------------- |
| Item              | A saved link with its metadata and optional note                                  |
| Space             | A user's own category of items, such as animals or furniture                      |
| Space note        | A running note on a space, written or recorded as audio                           |
| Item note         | An optional note on an item, also used to mark where the user stopped             |
| Shared space      | A space whose owner has invited specific people in                                |
| Card deck         | The view that shows a space's items one card at a time                            |
| Read later        | Swiping right on a card; the item returns in the next pass                        |
| Release           | Swiping left on a card; the item moves to Recently Deleted                        |
| In-progress shelf | A small set of slots per space for items opened but not finished                  |
| Capacity          | The number of items a space or set of spaces can hold                             |
| Timer             | The time an item can stay unopened before it expires                              |
| Recently Deleted  | Where finished, released and expired items wait 30 days before permanent deletion |

## Functional requirements

### Account (ACC-1)

- Users must be able to create an account, sign in and sign out.
- Sessions must persist in the installed web app.

### Capture (CAP-1 to CAP-4)

- On Android, the installed web app must appear in the system share sheet.
- On iOS, an Apple Shortcut must send shared links to an authenticated save endpoint.
- On desktop, users must be able to save through a bookmarklet or by pasting a link.
- The save sheet must list the user's spaces with slots left, and must block saving to a full space.
- An item note must be optional at capture.
- The same link must not be saved twice in one space.

### Content (EMB-1 to EMB-3)

- Each item must store URL, title, thumbnail URL, source and user notes, and no content.
- Public content from supported providers must play inline through official embeds.
- Content that can't be embedded must show as a link card.
- Content removed at the source must show as gone and be releasable in one action.

### Spaces and notes (SPC-1 to SPC-4)

- Users must be able to create, rename and delete spaces.
- Deleting a space must send its items to Recently Deleted.
- Each space must have one space note that autosaves, with optional audio recordings.
- Each item must support an optional note shown on its card.

### Card deck (DECK-1 to DECK-4)

- Opening a review must show the space's items one card at a time, in a fixed order for that pass.
- Swipe right must mark read later, swipe left must release, and tap must open the item.
- Every swipe must have a button and keyboard equivalent.
- Each card must show its item note, source and days left, with an "expiring soon" marker near the end.
- After \[TBD\] read-later passes, a card must offer only keep or release.
- The deck must end once every card has been handled.

### Item lifecycle and capacity (LIFE-1 to LIFE-5)

- Each item must get a timer of \[TBD\] months when saved.
- Swiping right must not change the timer.
- Unopened items whose timer runs out must move to Recently Deleted.
- Marking an item finished must move it to Recently Deleted, with an optional prompt to add to the space note.
- Marking an item not finished must save a stop point, move the item to the in-progress shelf, and add one month to its timer.
- The in-progress shelf must hold about three items per space; a full shelf must block opening a new item.
- Items in Recently Deleted must be restorable for 30 days, then deleted permanently.
- Personal spaces must share one item limit of \[TBD\]; each shared space must have its own limit of \[TBD\].

### Shared spaces (SHR-1 to SHR-4)

- A space owner must be able to invite specific people by single-use link (email invites deferred, ADR 0015).
- Invitees must see only the spaces they were invited to.
- Each item must show who added it, and each space must show items new since the member last opened it.
- Item progress must be per member: finishing an item hides it for that member only.
- When a member leaves, the items they added must stay.

### RSS (RSS-1 to RSS-2)

- Users must be able to add an RSS or Atom feed and route it to a space.
- Each feed must show at most \[TBD\] posts at a time, refilling from unseen posts as items are finished or released.

### Notifications (NOT-1)

- Commons must support web push on Android and on iOS home-screen installs.
- Users must be able to turn each notification type on or off.

## Non-functional requirements

| Area           | Requirement                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Platforms      | Installable web app on current Chrome (Android, desktop), Safari (iOS, macOS), Edge and Firefox              |
| Privacy        | Store only links, metadata and user notes; let users delete their account and all data                       |
| Embeds         | Render embeds in sandboxed iframes, allowing only listed providers                                           |
| Access         | Users can read and write only their own spaces and spaces they are members of                                |
| Accessibility  | WCAG 2.2 AA: 4.5:1 text contrast, full keyboard use, labelled controls, button equivalents for every gesture |
| Reliability    | Expiry and deletion jobs run daily, by each user's time zone, with failure alerts                            |
| Responsiveness | Layouts work from 360 px phone width to desktop                                                              |

## Out of scope

- Discovering or joining other people's spaces (parked).
- Scheduled drops and time-based filters.
- Public RSS output from spaces.
- Capacity measured in storage size.

## Open questions

- [ ] Timer length: 2 or 3 months.
- [ ] Capacity numbers for personal spaces and for each shared space.
- [ ] Read-later passes before the keep-or-release prompt.
- [ ] Per-feed RSS cap, and whether feed posts count toward personal capacity.
- [ ] RSS buffer of older posts: size, and whether it counts toward capacity.
- [ ] Whether a space opens straight into the deck or into an overview.
- [ ] What happens when an in-progress item is marked not finished again after its extra month.
- [ ] Shared spaces: who can release items, whether there is view-only access, and whether finished items still count toward capacity.
- [ ] Which events send notifications, and how often.
- [ ] Shared-space sync approach: see ADR 0012 (proposed). Storage is server-first (ADR 0011).

## User stories

There are 28 stories across nine areas. Each ID is referenced by the requirements above and by the GitHub Issues.

### Account

**ACC-1 Sign in.** As a user, I want to create an account and sign in, so that my spaces are mine and follow me across devices.

- A new user can create an account and sign in.
- A signed-in user stays signed in on the installed web app.
- Sign-in is by email and password or Google, with password recovery (ADR 0003).

### Capture

**CAP-1 Share from Android.** As an Android user, I want Commons in my share sheet, so that I can save a post without leaving the app I'm in.

- After installing the web app, Commons appears in the Android share sheet.
- Sharing a link opens the save sheet with the link filled in.

**CAP-2 Share from iOS.** As an iOS user, I want a Send to Commons option in my share sheet, so that saving works the same way as on Android.

- An Apple Shortcut is available to install from inside Commons.
- Running it from the share sheet sends the link to the user's Commons inbox or save sheet.
- Setup instructions take under a minute to follow.

**CAP-3 Save on desktop.** As a desktop user, I want to save the page I'm on, so that I can capture while browsing on a laptop.

- A bookmarklet saves the current page's URL to Commons.
- The user can also paste a link into Commons to save it.

**CAP-4 Choose a space at capture.** As a user, I want to pick a space and add a note when I save, so that I design my feed as I browse.

- The save sheet lists the user's spaces, including shared ones.
- Each space shows how many slots are left.
- A full space can't take the item, and the sheet offers to review that space.
- The note is optional and can be skipped in one tap.

### Content and embeds

**EMB-1 Play inline.** As a user, I want saved videos, reels and podcasts to play inside Commons, so that I don't land back in the platform's feed.

- Items from supported platforms play through the platform's official embed.
- The item's URL, title, thumbnail URL and source are stored. The content itself is not.

**EMB-2 Link card fallback.** As a user, I want items that can't be embedded to still be usable, so that every save has a place.

- Non-embeddable items show a card with title, source, the user's note and a link out.

**EMB-3 Removed content.** As a user, I want to know when saved content is gone, so that it doesn't take up a slot.

- When the source no longer returns the content, the card shows it as gone.
- A gone item can be released in one tap.

### Spaces and notes

**SPC-1 Manage spaces.** As a user, I want to create, rename and delete spaces, so that I can sort what I save into my own categories.

- The user can create, rename and delete a space.
- Deleting a space with items asks for confirmation and sends its items to Recently Deleted.

**SPC-2 Written space note.** As a user, I want a continuous written note on each space, so that I can capture what I learn across it.

- Each space has one note that the user can edit at any time.
- The note saves automatically.

**SPC-3 Audio space note.** As a user, I want to record audio into a space note, so that I can capture thoughts when typing is awkward.

- The user can record, play back and delete recordings in a space note.
- Recordings are listed in the order they were made.

**SPC-4 Item note.** As a user, I want to add a note to an item, so that I remember why I saved it or where I stopped.

- The user can add or edit a note on any item.
- The note shows on the front of the item's card.

### Card deck

**DECK-1 Review a space as cards.** As a user, I want a space's items shown one card at a time, so that I work through them instead of scanning a list.

- Opening a space shows the first card.
- Swipe right marks read later, swipe left releases, and open now plays or opens the item.
- Released items go to Recently Deleted.

**DECK-2 Card details.** As a user, I want each card to show its note and time left, so that I can decide quickly.

- Each card shows the item note (if any), source and countdown, for example "29 days left to read this".
- Items close to expiry are marked "expiring soon".

**DECK-3 Still want this.** As a user, I want an item I keep putting off to ask me to decide, so that read later doesn't go on forever.

- After a set number of read-later passes, the card shows "still want this?"
- The only choices are keep and release.

**DECK-4 Deck ends.** As a user, I want the deck to end, so that reviewing a space has a clear finish.

- Once every card has been dealt with, the deck shows an end state.
- Read-later cards return the next time the user opens the space.

### Item lifecycle and capacity

**LIFE-1 Item timer.** As a user, I want each item to expire if I never open it, so that my spaces don't fill with things I've lost interest in.

- Saving an item starts its timer.
- Swiping right does not change the timer.
- An item whose timer runs out while unopened moves to Recently Deleted.

**LIFE-2 Finish an item.** As a user, I want finished items to leave the space, so that slots free up.

- Marking an item finished moves it to Recently Deleted.
- Before it goes, Commons offers a skippable prompt to add to the space note.

**LIFE-3 Unfinished items.** As a user, I want to pick up where I stopped, so that unfinished items don't become a burden.

- Marking an item not finished asks where the user stopped and saves it as the item note.
- The item moves to the in-progress shelf of about three slots and gets one extra month.
- When the shelf is full, the user finishes or releases an item before starting another.

**LIFE-4 Recently Deleted.** As a user, I want to restore something I let go of, so that mistakes can be undone.

- Items in Recently Deleted show days left before permanent deletion.
- The user can restore an item within 30 days.
- After 30 days, the item is deleted permanently.

**LIFE-5 Capacity limits.** As a user, I want limited slots, so that I go through what I have before adding more.

- Personal spaces share one item limit. Each shared space has its own.
- The user sees slots left per space and across personal spaces.

### Shared spaces

**SHR-1 Invite people.** As a space owner, I want to invite specific people into a space, so that we can keep a joint list.

- The owner can invite by a single-use link that expires after 7 days. Email invites come later (ADR 0015).
- Invitees see only the space they were invited to.

**SHR-2 See activity.** As a member, I want to see who added what and what's new, so that I can follow the space without a feed.

- Each item shows who added it.
- The space shows how many items are new since the member last opened it.

**SHR-3 Per-person progress.** As a member, I want my progress to be mine, so that finishing something doesn't remove it for my friend.

- Finishing an item hides it for that member only.
- An unfinished item goes on the in-progress shelf of the member who opened it.

**SHR-4 Leave a space.** As a member, I want to leave a space without taking my items with me, so that the others keep what matters to them.

- A member can leave a shared space.
- Items they added stay in the space.

### RSS

**RSS-1 Subscribe to a feed.** As a user, I want to add an RSS feed and route it to a space, so that subscriptions arrive where they belong.

- The user can add a feed by URL and choose a space for it.
- The user can remove a feed.

**RSS-2 Feed cap.** As a user, I want each feed limited to a few posts at a time, so that subscriptions can't flood a space.

- Each feed shows up to its cap, for example 5 posts.
- Finishing or releasing a feed post fills the slot with the next unseen post.

### Notifications

**NOT-1 Notifications.** As a user, I want Commons to notify me about things that need me, so that items don't expire without my knowing.

- Commons can send web push notifications once the user allows them.
- Which events notify, and how often, is an open question.
