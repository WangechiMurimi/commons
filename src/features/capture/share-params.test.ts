import { MAX_TITLE_LENGTH } from "@/features/items/item-schema";
import { linkFromShareParams, titleFromShareParams } from "./share-params";

const at = (query: string) => linkFromShareParams(new URLSearchParams(query));

describe("linkFromShareParams", () => {
  it("takes an http(s) link from url", () => {
    expect(at("url=https%3A%2F%2Fexample.com%2Fa")).toBe(
      "https://example.com/a",
    );
  });

  it("pulls the first link out of text when url is missing", () => {
    expect(
      at("text=Look+at+this+https://example.com/x+and+https://other.example"),
    ).toBe("https://example.com/x");
  });

  it("drops trailing punctuation after a link in text", () => {
    expect(at("text=Read+this:+https://example.com/x.")).toBe(
      "https://example.com/x",
    );
  });

  it("keeps a closing bracket that belongs to the link", () => {
    expect(at("text=See+https://en.wikipedia.org/wiki/Foo_(bar)")).toBe(
      "https://en.wikipedia.org/wiki/Foo_(bar)",
    );
  });

  it("drops a closing bracket that only ends the sentence", () => {
    expect(at("text=(see+https://example.com/x)")).toBe(
      "https://example.com/x",
    );
    expect(at("text=(see+https://en.wikipedia.org/wiki/Foo_(bar)).")).toBe(
      "https://en.wikipedia.org/wiki/Foo_(bar)",
    );
  });

  it("keeps a closing square or curly bracket that belongs to the link", () => {
    expect(at("text=See+https://example.com/a[1]")).toBe(
      "https://example.com/a[1]",
    );
    expect(at("text=See+https://example.com/a{1}.")).toBe(
      "https://example.com/a{1}",
    );
  });

  it("drops a closing square or curly bracket that only ends the sentence", () => {
    expect(at("text=[see+https://example.com/x]")).toBe(
      "https://example.com/x",
    );
    expect(at("text={see+https://example.com/a[1]}")).toBe(
      "https://example.com/a[1]",
    );
  });

  it("finds a link without a scheme in text when it starts with www", () => {
    expect(at("text=Try+www.example.com.")).toBe("https://www.example.com");
    expect(at("text=Look+at+www.example.com/x")).toBe(
      "https://www.example.com/x",
    );
  });

  it("takes a domain with a path when it is the whole of the text", () => {
    expect(at("text=example.com/x")).toBe("https://example.com/x");
    expect(at("text=++example.com/x++")).toBe("https://example.com/x");
  });

  it("ignores a domain with a path inside other words", () => {
    expect(at("text=Look+at+example.com/x")).toBe("");
    expect(at("text=I+use+Node.js/Express")).toBe("");
  });

  it("prefers a link with a scheme over one without", () => {
    expect(at("text=example.com/a+or+https://other.example/b")).toBe(
      "https://other.example/b",
    );
  });

  it("falls back to text when url is not a link", () => {
    expect(at("url=nope&text=https://example.com/y")).toBe(
      "https://example.com/y",
    );
  });

  it("ignores the title", () => {
    expect(at("title=https://example.com/t")).toBe("");
  });

  it.each([
    ["nothing", ""],
    ["a non-http url", "url=javascript%3Aalert(1)"],
    ["text without a link", "text=just+some+words"],
    ["a non-http link in text", "text=ftp://example.com/file"],
    ["a dotted word that isn't a link", "text=Built+with+Node.js+today"],
    ["repeated empty params", "url=&text=&title="],
  ])("returns an empty link for %s", (_, query) => {
    expect(at(query)).toBe("");
  });
});

describe("titleFromShareParams", () => {
  const titleAt = (query: string) =>
    titleFromShareParams(new URLSearchParams(query));

  it("trims the shared title and collapses its whitespace", () => {
    expect(titleAt("title=++A+talk%0A+on%09slow+design++")).toBe(
      "A talk on slow design",
    );
  });

  it("caps the title at the length an item allows", () => {
    const title = titleAt(`title=${"a".repeat(MAX_TITLE_LENGTH + 20)}`);
    expect(title).toBe("a".repeat(MAX_TITLE_LENGTH));
  });

  it.each([
    ["no title", ""],
    ["a blank title", "title=+++"],
    ["a title that is a link", "title=https://example.com/t"],
    ["a title that is a link without a scheme", "title=www.example.com/t"],
  ])("returns null for %s", (_, query) => {
    expect(titleAt(query)).toBeNull();
  });
});
