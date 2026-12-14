import headers from "../../../public/_headers?raw";
import { EMBED_FRAME_ORIGINS } from "./embed";

// Netlify serves public/_headers in production; this keeps it in step with the embed allowlist.
describe("public/_headers", () => {
  const file = headers;
  const policy = /^\s*Content-Security-Policy:\s*(.+)$/m.exec(file)?.[1];

  it("sets a Content-Security-Policy for every path", () => {
    expect(file.trimStart().startsWith("/*")).toBe(true);
    expect(policy).toBeDefined();
  });

  it("limits frames to exactly the embed origins", () => {
    const frameSrc = policy
      ?.split(";")
      .map((d) => d.trim())
      .find((d) => d.startsWith("frame-src "));
    const origins = frameSrc?.split(/\s+/).slice(1).sort();
    expect(origins).toEqual([...EMBED_FRAME_ORIGINS].sort());
  });

  it("sets nothing but frame-src, so the rest of the app is unaffected", () => {
    expect(policy?.split(";").filter((d) => d.trim())).toHaveLength(1);
  });
});
