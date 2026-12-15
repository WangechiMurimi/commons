import "@testing-library/jest-dom/vitest";

// jsdom has no canvas and logs "Not implemented" for every getContext call.
// Null is what browsers return for a context they can't provide. Suites on the
// node environment have no DOM at all.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = () => null;
}
