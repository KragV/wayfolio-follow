# Wayfolio follow page

A read-only web page that lets family follow a Wayfolio trip. Open it with the trip's follow link
(`…/wayfolio-follow/#<secret>`). It contains no trip data: the trip is fetched from the server
using the secret in the link.

- `index.html`, `style.css`, `app.js`: the page
- `art/`, `art.js`: vehicles and icons made from the app's own drawings, and the Caveat font (SIL Open Font License, `art/caveat-OFL.txt`)
- `vendor/`: MapLibre GL JS (BSD-3-Clause), kept in the repo so the page needs no other scripts
- Map data: © OpenStreetMap contributors, served by OpenFreeMap

When `app.js`, `art.js` or `style.css` changes, raise the `?v=` number in `index.html` so phones load the new version.
