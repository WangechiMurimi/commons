import {
  FLICK_MIN_DISTANCE,
  FLICK_VELOCITY,
  TAP_SLOP,
  commitDistance,
  swipeOutcome,
  swipeProgress,
  swipeSlide,
  swipeTilt,
} from "./swipe";

const WIDTH = 400;

describe("commitDistance", () => {
  it("is 30% of the card width", () => {
    expect(commitDistance(WIDTH)).toBe(120);
  });

  it("never drops below the flick distance, so a card with no width can't commit on a twitch", () => {
    expect(commitDistance(0)).toBe(FLICK_MIN_DISTANCE);
  });
});

describe("swipeOutcome", () => {
  it("reads a pointer that barely moved as a tap that opens", () => {
    expect(swipeOutcome({ dx: 0, dy: 0, width: WIDTH, ms: 80 })).toBe("open");
    expect(
      swipeOutcome({ dx: TAP_SLOP, dy: -TAP_SLOP, width: WIDTH, ms: 80 }),
    ).toBe("open");
  });

  it("keeps for later past the threshold to the right and releases past it to the left", () => {
    expect(swipeOutcome({ dx: 120, dy: 0, width: WIDTH, ms: 2000 })).toBe(
      "later",
    );
    expect(swipeOutcome({ dx: -120, dy: 10, width: WIDTH, ms: 2000 })).toBe(
      "release",
    );
  });

  it("springs back from a slow drag short of the threshold", () => {
    expect(swipeOutcome({ dx: 119, dy: 0, width: WIDTH, ms: 2000 })).toBe(
      "none",
    );
    expect(swipeOutcome({ dx: -60, dy: 0, width: WIDTH, ms: 2000 })).toBe(
      "none",
    );
  });

  it("commits a fast flick short of the threshold", () => {
    expect(swipeOutcome({ dx: 60, dy: 0, width: WIDTH, ms: 80 })).toBe("later");
    expect(swipeOutcome({ dx: -60, dy: 0, width: WIDTH, ms: 80 })).toBe(
      "release",
    );
  });

  it("ignores a fast flick that is too short or mostly vertical", () => {
    expect(
      swipeOutcome({
        dx: FLICK_MIN_DISTANCE - 1,
        dy: 0,
        width: WIDTH,
        ms: 10,
      }),
    ).toBe("none");
    expect(swipeOutcome({ dx: 60, dy: 90, width: WIDTH, ms: 80 })).toBe("none");
  });

  it("springs back from a long drag that is mostly vertical", () => {
    // Someone scrolling past the card shouldn't release it.
    expect(swipeOutcome({ dx: 150, dy: 300, width: WIDTH, ms: 2000 })).toBe(
      "none",
    );
    expect(swipeOutcome({ dx: -150, dy: 150, width: WIDTH, ms: 2000 })).toBe(
      "none",
    );
  });

  it("commits a flick at exactly the flick speed, and not just under it", () => {
    const ms = 60 / FLICK_VELOCITY;
    expect(swipeOutcome({ dx: 60, dy: 0, width: WIDTH, ms })).toBe("later");
    expect(swipeOutcome({ dx: 60, dy: 0, width: WIDTH, ms: ms + 1 })).toBe(
      "none",
    );
  });

  it("ignores a flick as steep as it is wide", () => {
    expect(swipeOutcome({ dx: 60, dy: 60, width: WIDTH, ms: 80 })).toBe("none");
  });

  it("reads one pixel past the tap slop as a drag, not a tap", () => {
    expect(
      swipeOutcome({ dx: TAP_SLOP + 1, dy: 0, width: WIDTH, ms: 80 }),
    ).toBe("none");
  });

  it("treats an instant gesture as a fast flick", () => {
    expect(swipeOutcome({ dx: -60, dy: 0, width: WIDTH, ms: 0 })).toBe(
      "release",
    );
  });

  it("springs back from a vertical drag with no sideways movement", () => {
    expect(swipeOutcome({ dx: 2, dy: 200, width: WIDTH, ms: 300 })).toBe(
      "none",
    );
  });
});

describe("swipeTilt", () => {
  it("leans the card the way it is dragged, up to a cap", () => {
    expect(swipeTilt(0, WIDTH)).toBe(0);
    expect(swipeTilt(100, WIDTH)).toBeGreaterThan(0);
    expect(swipeTilt(-100, WIDTH)).toBeLessThan(0);
    expect(swipeTilt(5000, WIDTH)).toBe(swipeTilt(WIDTH, WIDTH));
  });
});

describe("swipeProgress", () => {
  it("runs from 0 at rest to 1 at the threshold, on either side", () => {
    expect(swipeProgress(0, WIDTH)).toBe(0);
    expect(swipeProgress(60, WIDTH)).toBe(0.5);
    expect(swipeProgress(-240, WIDTH)).toBe(1);
  });
});

describe("swipeSlide", () => {
  it("follows a drag that is mostly sideways", () => {
    expect(swipeSlide(150, 40)).toBe(150);
    expect(swipeSlide(-150, -40)).toBe(-150);
  });

  it("stays at rest for a drag at least as steep as it is wide, which can't commit", () => {
    expect(swipeSlide(200, 250)).toBe(0);
    expect(swipeSlide(-200, 200)).toBe(0);
  });
});
