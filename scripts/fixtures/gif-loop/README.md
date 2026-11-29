# GIF fixture source

`frame-1.svg` and `frame-2.svg` are the two frames of
`public/fixtures/gif-loop.gif`. Frame 1 is also rendered as
`public/fixtures/gif-loop-poster.png` for the reduced-motion fallback.

The checked-in GIF is 640×360, has two frames, and is well below the 2 MB
budget. The export test verifies those properties after `next build`.
