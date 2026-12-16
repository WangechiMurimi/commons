# Commons — Product Requirements

Dec 6, 2026 · @Wangechi Murimi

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
- **Content hosting:** for saved content, Commons stores links, metadata and user notes only.
- **Native apps:** Commons is a web app.
- **Archiving:** items expire by default.

## Glossary

| Term              | Meaning                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Item              | A saved link with its metadata                                                                                                                               |
| Space             | A user's own category of items, such as animals or furniture                                                                                                 |
| Space note        | A running written note on a space; item notes are added to it as entries                                                                                     |
| Item note         | An optional note about an item, such as why the user saved it, added to the space note under the item's title and link                                       |
| Shared space      | A space whose owner has invited specific people in                                                                                                           |
| Card deck         | The view that shows a space's items one card at a time                                                                                                       |
| Read later        | Swiping right on a card; the card moves to the back of the deck and its timer keeps running                                                                  |
| Release           | Swiping left on a card; the item moves to Recently Deleted                                                                                                   |
| In-progress shelf | Eight slots per space for items opened but not finished                                                                                                      |
| Capacity          | The number of items a space or set of spaces can hold                                                                                                        |
| Timer             | The time an item can stay unopened before it expires                                                                                                         |
| Recently Deleted  | Where finished, released and expired items wait 30 days before permanent deletion. Shown to users as "Let go"; code and requirements keep "Recently Deleted" |

## Functional requirements

Each area lists the stories it covers. Values marked \[TBD\] are open questions below.

### Account (ACC-1)

- Users must be able to create an account, sign in and sign out.
- Sessions must persist in the installed web app.
- Users must be able to edit their profile: name, email, profile photo and cover image.
- A brand-new account must open to a first-run checklist (create a space, save a link, try the deck) that can be skipped and doesn't come back once finished.

### Capture (CAP-1 to CAP-4)

- On Android, the installed web app must appear in the system share sheet.
- On iOS, an Apple Shortcut must send shared links to an authenticated save endpoint.
- On desktop, users must be able to save through a bookmarklet or by pasting a link.
- The save sheet must list the user's spaces with slots left, and must block saving to a full space.
- At capture, an item note must be optional and hidden until the user chooses to add one.
- The same link must not be saved twice in one space.

### Content (EMB-1 to EMB-3)

- Each item must store URL, title, thumbnail URL and source, and no content.
- Public content from supported providers must play inline through official embeds.
- Content that can't be embedded must show as a link card.
- Content removed at the source must show as gone and be releasable in one action.

### Spaces and notes (SPC-1, SPC-2, SPC-4)

- Users must be able to create, rename and delete spaces.
- Deleting a space must send its items to Recently Deleted.
- Each space must have one written space note that autosaves.
- Users must be able to add a note about any item. It must be added to the space note under the item's title and link, and must stay there after the item is deleted. Cards must not show it. In a shared space the note is visible to every member, and its header names who wrote it.
- Opening a space must show its deck, space note and in-progress shelf together.

### Card deck (DECK-1, DECK-2, DECK-4, DECK-5)

- Opening a space must show the space's items one card at a time, ordered by urgency, fewest days left first.
- Swipe right must mark read later, swipe left must release, and tap must open the item. A release must offer an immediate undo.
- Every swipe must have a button and keyboard equivalent.
- Each card must show its source and days left, with an "expiring soon" marker near the end.
- Once every card has been seen, the deck must show a translucent end card: "All done!" when every card was handled, or "Saved for later" when the cards left were all put off, with a way to go round again.
- Read later must move the card to the back of the deck, and can repeat until the item's timer runs out.
- Users must be able to switch a space between the deck and a grid that shows the same items, in the same order, with the same actions.

### Item lifecycle and capacity (LIFE-1 to LIFE-5)

- Each item must get a timer of \[TBD\] months when saved.
- Swiping right must not change the timer.
- Unopened items whose timer runs out must move to Recently Deleted.
- Marking an item finished must move it to Recently Deleted, with an optional prompt to add to the space note.
- Marking an item not finished must save a stop point, move the item to the in-progress shelf, and add one month to its timer.
- The in-progress shelf must hold eight items per space. When it is full, opening a new item must offer a swap: the user sends one in-progress item back to the deck. A swapped item gets 15 extra days, once per item.
- Items in Recently Deleted must be restorable for 30 days, then deleted permanently.
- Restoring must return an item to its space only if the space has a free slot; when it is full, Commons must say so and leave the item in Recently Deleted.
- Personal spaces must share one item limit of \[TBD\]; each shared space must have its own limit of \[TBD\].
- Items on the in-progress shelf must count toward capacity.

### Shared spaces (SHR-1 to SHR-4)

- A space owner must be able to invite specific people by single-use link (email invites deferred, ADR 0015).
- Invitees must see only the spaces they were invited to.
- Before a space's note is first shown to invitees, the owner must choose whether to show it. If not, it must be copied into a personal space the owner picks and cleared from the shared space.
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

| Area           | Requirement                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Platforms      | Installable web app on current Chrome (Android, desktop), Safari (iOS, macOS), Edge and Firefox                                                                                                                                |
| Privacy        | For saved content, store only links, metadata and user notes, never the content itself. Profile details (name, email, photo, cover) are account data. Let users download all their data, and delete their account and all data |
| Embeds         | Render embeds in sandboxed iframes, allowing only listed providers                                                                                                                                                             |
| Access         | Users can read and write only their own spaces and spaces they are members of                                                                                                                                                  |
| Accessibility  | WCAG 2.2 AA: 4.5:1 text contrast, full keyboard use, labelled controls, button equivalents for every gesture                                                                                                                   |
| Reliability    | Expiry and deletion jobs run daily, by each user's time zone, with failure alerts                                                                                                                                              |
| Responsiveness | Layouts work from 360 px phone width to desktop                                                                                                                                                                                |

## Out of scope

- Discovering or joining other people's spaces (parked).
- Scheduled drops and time-based filters.
- Public RSS output from spaces.
- Capacity measured in storage size.

## Open questions

- [ ] Timer length: 2 or 3 months.
- [ ] Capacity numbers for personal spaces and for each shared space.
- [ ] Per-feed RSS cap, and whether feed posts count toward personal capacity.
- [ ] RSS buffer of older posts: size, and whether it counts toward capacity.
- [ ] What happens when an in-progress item is marked not finished again after its extra month.
- [ ] Whether the extra month for marking an item not finished still applies alongside the 15 days a swap gives.
- [ ] Shared spaces: who can release items, whether there is view-only access, and whether finished items still count toward capacity.
- [ ] Which events send notifications, and how often.
- [ ] Shared-space sync approach and stack: see ADR 0012 to ADR 0014 (proposed). Storage is server-first (ADR 0011).

## Related documents

- [Architecture decisions](adr/README.md)
- Commons — Product Proposal (kept outside the repository)
- GitHub Issues: epics E1–E10 and their tasks, each referencing the story IDs below.

## User stories

There are 27 stories across nine areas. Each ID is referenced by the requirements above and by the GitHub Issues. DECK-3 and SPC-3 were retired and their IDs are not reused.

### Account

**ACC-1 Sign in.** As a user, I want to create an account and sign in, so that my spaces are mine and follow me across devices.

- A new user can create an account and sign in.
- A signed-in user stays signed in on the installed web app.
- The user can change their name, email, profile photo and cover image in settings.
- Sign-in is by email and password or Google, with password recovery (ADR 0003).
- A brand-new account sees a three-step checklist on the home page until it finishes or skips it.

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

**CAP-4 Choose a space at capture.** As a user, I want to pick a space and, if I like, add a note when I save, so that I design my feed as I browse.

- The save sheet lists the user's spaces, including shared ones.
- Each space shows how many slots are left.
- A full space can't take the item, and the sheet offers to review that space.
- The note is hidden behind "Add a note" and goes into the space note under the item's title and link.
- The title can be edited before saving.

### Content and embeds

**EMB-1 Play inline.** As a user, I want saved videos, reels and podcasts to play inside Commons, so that I don't land back in the platform's feed.

- Items from supported platforms play through the platform's official embed.
- The item's URL, title, thumbnail URL and source are stored. The content itself is not.

**EMB-2 Link card fallback.** As a user, I want items that can't be embedded to still be usable, so that every save has a place.

- Non-embeddable items show a card with title, source and a link out.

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

**SPC-4 Item note.** As a user, I want to note why an item matters to me, so that the thought stays after the item has gone.

- The user can add a note from any item. It is optional and hidden until the user chooses to add one.
- The note is added to the space note, headed with the item's title and link.
- In a shared space, the note is visible to every member, and its header also names who wrote it.
- The note stays in the space note after the item is released, finished, expired or deleted.
- Cards don't show notes (ADR 0019).

### Card deck

**DECK-1 Review a space as cards.** As a user, I want a space's items shown one card at a time, so that I can work through them one at a time.

- Opening a space shows its deck, space note and in-progress shelf, starting with the card closest to expiring.
- Swipe right marks read later, swipe left releases, and open now plays or opens the item.
- Released items go to Recently Deleted.
- A release can be undone straight away.

**DECK-2 Card details.** As a user, I want each card to show its source and time left, so that I can decide quickly.

- Each card shows its source and countdown, for example "29 days left to read this".
- Items close to expiry are marked "expiring soon".
- The user can rename a saved item; in a shared space, the member who added it or the owner.

**DECK-4 Read later.** As a user, I want to put a card off without losing it, so that I can come back to it when I'm ready.

- Read later moves the card to the back of the deck.
- Read later does not change the timer. When the timer runs out, the item moves to Recently Deleted.
- Once every card has been seen, a translucent end card says "All done!" or, if the rest were put off, "Saved for later", with a way to go round again.

**DECK-5 Grid view.** As a user, I want to see all of a space's items at once, so that I can choose what to pick up next.

- A switch changes a space between the deck and a grid.
- The grid shows the same items, in the same order, with open and release.

### Item lifecycle and capacity

**LIFE-1 Item timer.** As a user, I want each item to expire if I never open it, so that my spaces don't fill with things I've lost interest in.

- Saving an item starts its timer.
- Swiping right does not change the timer.
- An item whose timer runs out while unopened moves to Recently Deleted.

**LIFE-2 Finish an item.** As a user, I want finished items to leave the space, so that slots free up.

- Marking an item finished moves it to Recently Deleted.
- Before it goes, Commons offers a skippable prompt to add to the space note.

**LIFE-3 Unfinished items.** As a user, I want to pick up where I stopped, so that unfinished items don't become a burden.

- Marking an item not finished asks where the user stopped and saves it with the item.
- The item moves to the in-progress shelf of eight slots and gets one extra month.
- When the shelf is full, opening another item offers a swap: the user sends an in-progress item back to the deck. A swapped item gets 15 extra days, once.

**LIFE-4 Recently Deleted.** As a user, I want to restore something I let go of, so that mistakes can be undone.

- Items in Recently Deleted show days left before permanent deletion.
- The user can restore an item within 30 days.
- An item can only be restored to a space with a free slot. If the space is full, Commons says so and the item stays in Recently Deleted.
- After 30 days, the item is deleted permanently.

**LIFE-5 Capacity limits.** As a user, I want limited slots, so that I go through what I have before adding more.

- Personal spaces share one item limit. Each shared space has its own.
- Items in progress count toward the limit, as well as items waiting in the deck.
- The user sees slots left per space and across personal spaces.

### Shared spaces

**SHR-1 Invite people.** As a space owner, I want to invite specific people into a space, so that we can keep a joint list.

- The owner can invite by a single-use link that expires after 7 days. Email invites come later (ADR 0015).
- Invitees see only the space they were invited to.
- When the owner creates the first invite for a space whose note has text, Commons asks whether invited members may see it. If not, the note is copied into a personal space the owner picks and the shared note is cleared (ADR 0019).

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
