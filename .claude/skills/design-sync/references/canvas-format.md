# Claude Design canvas format

A Design canvas artifact holds its files under `project/`.

## canvas.json

The index of the canvas.

- `boards`: one entry per screen file, keyed by file name, with `x`, `y`, `w`, `h` (position and size on the canvas) and `title` (the label shown on the canvas).
- `order`: the screens in reading order. Use it as the intended flow.
- `notes`: text labels placed on the canvas. They are annotations for people, not screens.
- `pages`: optional groupings of boards.

Moving a board (`x`, `y`) is not a design change. A changed `title` or `order` is worth mentioning but needs no code.

## Screen files (`*.dc.html`)

Each board is a standalone HTML file:

- `<helmet>`: fonts and global CSS for that screen. Font links show which typefaces the design uses.
- `<x-dc>`: the screen's markup. Styles are inline, so each element's look is in its `style` attribute.
- `<script type="text/x-dc" data-dc-script>`: optional screen logic (a `Component` class). `data-props` with `$preview` gives the screen's intended width and height.
- `<a href="Other.dc.html">`: a link between screens. Treat it as navigation in the app.
- Interactive states may be written with the canvas's own template tags (for example `<sc-if>`). Read them as states to support, not as code to keep.

Ignore `support.js` and anything under `artifact-type/`; they belong to the canvas viewer.
