import { QueryClient } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInMemorySpacesRepository } from "@/features/spaces/spaces-repository";
import type { Space } from "@/features/spaces/space-schema";
import { renderAt } from "@/test/render-app";
import type { Feed } from "./feed-schema";
import { createInMemoryFeedsRepository } from "./feeds-repository";
import type { FeedsRepository } from "./feeds-repository";

const READING: Space = {
  id: "3f0c9a52-7d1e-4b8a-9c2f-1a2b3c4d5e6f",
  name: "Reading",
  colour: "sage",
  createdAt: "2026-12-10T12:00:00.000Z",
};
const TRAVELS: Space = {
  id: "5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f",
  name: "Our travels",
  colour: "clay",
  createdAt: "2026-12-11T12:00:00.000Z",
  shared: true,
  role: "member",
};
const URL_A = "https://example.com/feed.xml";

const feed = (over: Partial<Feed> = {}): Feed => ({
  id: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  spaceId: READING.id,
  url: URL_A,
  title: null,
  createdAt: "2026-12-14T10:00:00.000Z",
  ...over,
});

async function open(
  opts: { feeds?: Feed[]; spaces?: Space[]; repository?: FeedsRepository } = {},
) {
  const user = userEvent.setup();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const spacesRepository = createInMemorySpacesRepository({
    seed: opts.spaces ?? [READING, TRAVELS],
  });
  await renderAt("/feeds", {
    queryClient,
    feedsRepository:
      opts.repository ?? createInMemoryFeedsRepository({ seed: opts.feeds }),
    spacesRepository,
  });
  await screen.findByRole("heading", { name: "Feeds" });
  return Object.assign(user, { queryClient, spacesRepository });
}

describe("FeedsPage", () => {
  it("sets the page title", async () => {
    await open();
    expect(document.title).toContain("Feeds");
  });

  it("says when there are no feeds", async () => {
    await open();
    expect(await screen.findByText("No feeds yet.")).toBeInTheDocument();
  });

  it("lists each feed with its title, or its address, and its space", async () => {
    await open({
      feeds: [
        feed({
          title: "Example Weekly",
          createdAt: "2026-12-14T11:00:00.000Z",
        }),
        feed({
          id: "8b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e",
          url: "https://other.example/rss",
          spaceId: TRAVELS.id,
        }),
      ],
    });
    const list = await screen.findByRole("list", { name: "Your feeds" });
    const [first, second] = within(list).getAllByRole("listitem");
    expect(first).toHaveTextContent("Example Weekly");
    expect(first).toHaveTextContent("Reading");
    expect(second).toHaveTextContent("https://other.example/rss");
    expect(second).toHaveTextContent("Our travels");
  });

  it("adds a feed to the chosen space, shared spaces included", async () => {
    const user = await open();
    await user.type(
      await screen.findByLabelText("Feed URL"),
      "https://news.example/atom.xml",
    );
    await user.selectOptions(
      screen.getByLabelText("Space"),
      "Our travels (shared)",
    );
    await user.click(screen.getByRole("button", { name: "Add feed" }));

    const item = await screen.findByRole("listitem");
    expect(item).toHaveTextContent("https://news.example/atom.xml");
    expect(item).toHaveTextContent("Our travels");
    expect(screen.getByLabelText("Feed URL")).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Added https://news.example/atom.xml to Our travels.",
    );
  });

  it("offers the first space until another is chosen", async () => {
    await open();
    await waitFor(() =>
      expect(screen.getByLabelText("Space")).toHaveDisplayValue("Reading"),
    );
  });

  it("explains an address that isn't a web address, and keeps what was typed", async () => {
    const user = await open();
    await user.type(await screen.findByLabelText("Feed URL"), "feed.example");
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a web address that starts with http:// or https://",
    );
    expect(screen.getByLabelText("Feed URL")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Feed URL")).toHaveValue("feed.example");
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("names the space when the feed already goes there", async () => {
    const user = await open({ feeds: [feed()] });
    await user.type(await screen.findByLabelText("Feed URL"), URL_A);
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This feed already goes to Reading",
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("allows the same feed in a different space", async () => {
    const user = await open({ feeds: [feed()] });
    await user.type(await screen.findByLabelText("Feed URL"), URL_A);
    await user.selectOptions(
      screen.getByLabelText("Space"),
      "Our travels (shared)",
    );
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    await waitFor(() =>
      expect(screen.getAllByRole("listitem")).toHaveLength(2),
    );
  });

  it("clears the error once the address is changed and added", async () => {
    const user = await open();
    const field = await screen.findByLabelText("Feed URL");
    await user.type(field, "nope");
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    await screen.findByRole("alert");
    await user.clear(field);
    await user.type(field, URL_A);
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    await screen.findByRole("listitem");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a message when adding fails for another reason", async () => {
    const user = await open({
      repository: {
        ...createInMemoryFeedsRepository(),
        add: () => Promise.reject(new Error("boom")),
      },
    });
    await user.type(await screen.findByLabelText("Feed URL"), URL_A);
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not add the feed. Please try again.",
    );
  });

  it("asks before removing, and keeps the feed on Keep", async () => {
    const user = await open({ feeds: [feed({ title: "Example Weekly" })] });
    const remove = await screen.findByRole("button", {
      name: "Remove Example Weekly",
    });
    await user.click(remove);

    const confirm = screen.getByRole("group", {
      name: "Remove Example Weekly",
    });
    const keep = within(confirm).getByRole("button", { name: "Keep" });
    expect(keep).toHaveFocus();
    await user.click(keep);

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(remove).toHaveFocus();
    expect(screen.getByRole("listitem")).toHaveTextContent("Example Weekly");
  });

  it("removes the feed once confirmed, and moves focus to the heading", async () => {
    const user = await open({ feeds: [feed({ title: "Example Weekly" })] });
    await user.click(
      await screen.findByRole("button", { name: "Remove Example Weekly" }),
    );
    await user.click(screen.getByRole("button", { name: "Yes, remove" }));

    expect(await screen.findByText("No feeds yet.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Removed Example Weekly.",
    );
    expect(screen.getByRole("heading", { name: "Feeds" })).toHaveFocus();
  });

  it("says so when removing fails, and leaves the feed", async () => {
    const user = await open({
      repository: {
        ...createInMemoryFeedsRepository({ seed: [feed()] }),
        remove: () => Promise.reject(new Error("boom")),
      },
    });
    await user.click(
      await screen.findByRole("button", { name: `Remove ${URL_A}` }),
    );
    await user.click(screen.getByRole("button", { name: "Yes, remove" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not remove the feed. Please try again.",
    );
    expect(screen.getByRole("listitem")).toBeInTheDocument();
  });

  it("points to Manage spaces when there is no space to send a feed to", async () => {
    await open({ spaces: [] });
    expect(
      await screen.findByRole("link", { name: "Create a space first" }),
    ).toHaveAttribute("href", "/spaces");
    expect(screen.getByRole("button", { name: "Add feed" })).toBeDisabled();
  });

  it("says when the feeds can't be loaded", async () => {
    await open({
      repository: {
        ...createInMemoryFeedsRepository(),
        list: () => Promise.reject(new Error("boom")),
      },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load your feeds. Please refresh the page.",
    );
  });

  it("marks shared spaces in the picker, so same-named spaces differ", async () => {
    await open({
      spaces: [
        READING,
        {
          ...TRAVELS,
          id: "9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f",
          name: "Reading",
        },
      ],
    });
    expect(
      await screen.findByRole("option", { name: "Reading (shared)" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Reading" })).toBeInTheDocument();
  });

  it("doesn't say there is no space, and holds Add back, while spaces load", async () => {
    await renderAt("/feeds", {
      feedsRepository: createInMemoryFeedsRepository(),
      spacesRepository: {
        ...createInMemorySpacesRepository(),
        list: () => new Promise(() => {}),
      },
    });
    await screen.findByRole("heading", { name: "Feeds" });
    expect(
      screen.queryByRole("link", { name: "Create a space first" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add feed" })).toBeDisabled();
  });

  it("falls back to the first space when the chosen one is gone, and submits that", async () => {
    const user = await open();
    await user.selectOptions(
      await screen.findByLabelText("Space"),
      "Our travels (shared)",
    );
    await act(async () => {
      await user.spacesRepository.remove(TRAVELS.id);
      await user.queryClient.invalidateQueries({ queryKey: ["spaces"] });
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Space")).toHaveDisplayValue("Reading"),
    );
    await user.type(screen.getByLabelText("Feed URL"), URL_A);
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    expect(await screen.findByRole("listitem")).toHaveTextContent(
      "Goes to Reading",
    );
  });

  it("labels no field with the Create a space link", async () => {
    await open({ spaces: [] });
    await screen.findByRole("link", { name: "Create a space first" });
    expect(screen.queryByLabelText("Space")).not.toBeInTheDocument();
    expect(screen.getByText("Space").tagName).not.toBe("LABEL");
  });

  describe("removal confirmation", () => {
    async function confirming(repository?: FeedsRepository) {
      const user = await open({
        repository:
          repository ?? createInMemoryFeedsRepository({ seed: [feed()] }),
      });
      await user.click(
        await screen.findByRole("button", { name: `Remove ${URL_A}` }),
      );
      return user;
    }

    it("is an inline group described by its message", async () => {
      await confirming();
      const group = screen.getByRole("group", { name: `Remove ${URL_A}` });
      expect(group).toHaveAccessibleDescription(
        "Posts from this feed stop arriving. Items already saved stay.",
      );
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("treats Escape as Keep", async () => {
      const user = await confirming();
      await user.keyboard("{Escape}");
      expect(
        screen.queryByRole("group", { name: `Remove ${URL_A}` }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: `Remove ${URL_A}` }),
      ).toHaveFocus();
    });

    it("keeps focus on the button while removing", async () => {
      const user = await confirming({
        ...createInMemoryFeedsRepository({ seed: [feed()] }),
        remove: () => new Promise(() => {}),
      });
      const yes = screen.getByRole("button", { name: "Yes, remove" });
      await user.click(yes);
      expect(yes).toHaveFocus();
      expect(yes).toHaveAttribute("aria-disabled", "true");
      expect(yes).toHaveTextContent("Removing…");
    });

    it("moves focus to Keep when removing fails", async () => {
      const user = await confirming({
        ...createInMemoryFeedsRepository({ seed: [feed()] }),
        remove: () => Promise.reject(new Error("boom")),
      });
      await user.click(screen.getByRole("button", { name: "Yes, remove" }));
      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Keep" })).toHaveFocus();
    });
  });
});
