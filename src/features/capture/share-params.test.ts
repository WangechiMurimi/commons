import { linkFromShareParams } from "./share-params";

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
    ["repeated empty params", "url=&text=&title="],
  ])("returns an empty link for %s", (_, query) => {
    expect(at(query)).toBe("");
  });
});
