// Controls on the frame get a white ring; controls on the sheet keep the clay ring.
export const FRAME_FOCUS_RING =
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-frame-foreground";

// Inset, because the active nav item joins the sheet and an outset ring would spill onto the frame.
export const SHEET_FOCUS_RING =
  "focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring";
