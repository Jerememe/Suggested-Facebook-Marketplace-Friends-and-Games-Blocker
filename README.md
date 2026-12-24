# Facebook Recommendation Blocker

A small Chrome extension that hides recommendation areas on Facebook Marketplace,
Friends, and Games. Facebook sidebars and normal search controls remain
available. Marketplace search results remain available too.

Also hides Marketplace search listings with text about women's clothing, dresses, costumes,
and related terms are hidden. The optional photo filter can also hide listings
whose images depict women or girls.

## Install in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked** and choose this folder.
4. Refresh Facebook.

On a Marketplace search page, select **Turn on photo filter** to enable image
checks. They use Chrome's on-device Prompt API, so listing images are processed
locally and are not uploaded. Chrome may need to download its local model, and
photo filtering depends on Chrome and device support. Text filtering works
without the on-device model.

## Pages covered

- `facebook.com/marketplace` — hides the browse feed.
- `facebook.com/friends` — hides the suggested people area.
- `facebook.com/gaming/play` — hides the recommended games area.
