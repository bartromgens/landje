# Context
Land Kooiweg, Polder over den Graaf, the Netherlands. About 2 hectares, mine since 2021: half grassland, half thin poplar forest. It was horse pasture. I mow the grassland by scythe, in patches, to get more flowers and wildlife. The wet ditches stay unmown, I dig ponds, and the forest is left to rewild.

Audience: friends and family, mostly on phones, who want to see pictures, get a feeling for the place and follow what I do. The management plan, soil and water pages are for the more curious reader. I add content at home, not in the field: about 10 visits a year, with about 5 photos each.

# Rules
- Site text in Dutch, plain and warm, no jargon. Code, commits and PRs in English.
- Pictures first: a page should work for someone who only looks at the photos.
- Visitor pages and their API endpoints are public and read-only. Only I log in, via Django admin. No login link in the navigation.
- Search engines and AI services may find and read the site. Public pages have no `noindex`; `/login`, `/status` and addresses that do not exist do, and the latter answer with status 404. `/robots.txt` welcomes everyone, without rules for separate bots, and only keeps them out of `/admin/`. `/sitemap.xml` lists every public page and logbook entry, and every page names its official address on `https://landjebeesd.nl`.
- The HTML of each public page already has its heading, its full text (on "Foto's" the captions and dates with small images) and links to all pages in menu order (one list for both, `frontend/public/content/menu.json`), for AI services and search engines that run no scripts. It is the same text as on the page, from the same files. With JavaScript visitors do not see it and nothing jumps; without, the page is readable.
- Never invent facts, texts, species, dates or shapes. Ask me, or leave the part out and list it in the PR.
- Nothing about neighbours, and no recognisable people without their consent.
- Usable at 360 px wide and by keyboard, with alt text on images.
- No PostGIS: store shapes as GeoJSON.
- Every visitor page gets a logged-out smoke test that also passes when there is no content.

# Where the content lives
All content lives in this repository, not in a database: photos, captions, texts, log entries and shapes. I am the only author, and Git gives history and a backup.
- I send photos and texts, and keep the original photos myself. Whoever adds them puts the new originals temporarily in `content-in/photos/` (gitignored), runs `import_photos` and commits the result.
- The photo captions and settings, the home page selection, the parcel outline and clean copies of my GPX tracks are in `content/`, which is committed. The command turns these, and any new originals, into the web images and data files that are committed. Nobody needs all originals: everything else works without them, also for agents, so data files are never edited by hand.
- The repository is public, branches and PRs included. Drafts and original photos stay in `content-in/` and are never committed.
- Changing the size or quality of the web images rewrites all of them and makes the repository grow for good, so do that rarely.

Each text has one copy, so there is nothing to keep in sync. These are my words: change them only when I ask.
- Home text: `frontend/public/content/home.md`.
- Short texts about the height: `boven.md` ("Het land van boven"), `hoogte-kort.md` (on "Het plan") and `hoogte.md` ("Hoogte en planten") in `frontend/public/content/`.
- The end of "Wie woont hier", about Waarneming.nl: `frontend/public/content/waarneming.md`.
- Log entries: one Markdown file per visit in `content/logboek/`, explained in the README.
- Plan for visitors: `frontend/public/content/plan.md`.
- Species on "Wie woont hier": `frontend/public/content/bewoners.md`.
- Management plan, soil and water: `beheerplan.md`, `bodem.md` and `water.md` in `docs/`.
- Link previews of the pages: title, text and photo in `content/previews.toml`.
- Background page: `achtergrond.md` in `docs/`. It only introduces and links; the details stay in the three documents above.

# Photos and location
- Read location and date taken from each photo's EXIF and keep them as data, so photos can appear on the map.
- The resized web images themselves contain no metadata; the site uses the stored data.
- Publish a location only if it is inside the parcel outline. Otherwise keep the photo, leave out the location and warn me. Without an outline, publish no locations.
- Each photo has a "show on map" setting, on by default. I turn it off for the heikikker (moor frog) and other vulnerable species. When it is off, the location is in no public file or API response.
- GPX tracks of my work on the land may be public, with their route and times of day, in the repository and on the site. Leave out any part outside the parcel outline, such as the way there. Heart rate and other body data in a GPX are never used, committed or published.

# What exists
- **Home** (/), from top to bottom: one large overview photo with the title; on phones (below 768 px, where the toolbar only has the menu icon) four outlined pills to Foto's, Logboek, Wie woont hier and Het plan, in the order and with the names of the menu, on two lines when they do not fit (a filled pill always means the current page); the home text; the first 6 highlight photos; an album block; the next 6 highlights; a "Laatst op het land" block; the remaining highlights; and a "Wie woont hier" block. Highlights are flowers, animals, and overviews of the grassland and the forest; I choose them and their order in `content/home.toml`. On a wide screen (4 columns) the album block comes after 8 photos, so no row is left half empty. With fewer than 18 highlights the first two blocks come after the 6th and 12th photo, or after the last one, and the third after all photos. Opening a highlight lets people swipe through all highlights.
  - The album block (dark green, with an arrow) links to /fotos and shows one small photo per season: the newest photo of that season that is not a highlight. A season without one is left out.
  - The "Wie woont hier" block looks like the album block and links to /bewoners. It says how many species there are ("87 soorten die ik op het land heb gezien"), counted from `bewoners.md`, and shows the photos of `residents` in `content/home.toml`, which need not be in the album. Without that list it has no photos; without `bewoners.md` it is not shown.
  - "Laatst op het land" shows the newest log entry (first photo, date, title, linking to the entry) and a link "Naar het logboek". Without a photo only date and title; without entries the block is not shown.
  - The menu order, in the toolbar and the menu: Foto's, Logboek, Wie woont hier, Het plan, Achtergrond.
- **Menu and pills** for the background pages (Beheerplan, Bodem, Water en poelen, Hoogte en planten; part of the menu list in `frontend/public/content/menu.json`):
  - In the menu on a phone they are below "Het plan", indented and in slightly smaller text. Every item is at least 44 px high; a low screen scrolls the menu. On one of these pages only that page is marked as current.
  - The toolbar (from 768 px) keeps its five items, nothing folds open, and "Het plan" stays underlined on these pages.
  - A row of pills, styled as on home, right below the title: Het plan and the four pages, the current one filled. From 768 px it is on all five. On a phone it is only on "Het plan", without the pill "Het plan".
- **"Het plan"** (/plan): the plan in short sections, each with a photo when I supply one. The management plan, soil and water documents are at /plan/beheerplan, /plan/bodem and /plan/water.
  - "Het land van boven" comes right after the first section, the goal (at the end without sections): an aerial photo and a height map (AHN) in exactly the same crop, with a slider to wipe from one to the other ("Luchtfoto" left, "Hoogtekaart" right, starting in the middle). Everything outside the outline is faded, with a thin white line along it. A checkbox "Bomen" (off at first) shows the trees on the height map as a separate layer, and a small legend gives the height colours in metres NAP. The credits are below the pictures. From 800 px wide the picture is on the right, at most 420 px wide, and the text, slider, checkbox and legend are on the left; narrower, everything is below each other. The picture is never more than 65% of the screen high. The images are made by `fetch_relief` and committed in `frontend/public/content/boven/`; the site loads nothing from other servers. Without those files the section is not shown.
  - "Een paar decimeter maakt het verschil" comes right after it, as short as the other sections: one drawing in the place of a photo (left from 800 px wide, above the text when narrower), a few sentences and the link "Bekijk het hoogteprofiel". The drawing is one greppel enlarged (see below), with "Hoogte sterk uitvergroot" under it. Without `boven/profiel.json` only the text is shown.
- **"Hoogte en planten"** (/plan/hoogte, linked from that section and from "Achtergrond"): the full story, looking like the document pages. Why a few decimetres matter, a link to "Water en poelen", and three drawings below each other. The grassland on the height map with a line from A to B; the height profile along that line, from ditch to ditch, with the five greppels and a sketched pond in the middle one; and one greppel enlarged, mown on the side of A and rough on the other, with eight plants at their height. The heights come from AHN and are made by `fetch_relief` (`boven/profiel.json`). Without that file only the text is shown.
- **"Foto's"** (/fotos): all photos by year and season, with captions and full-screen swiping.
- **"Logboek"** (/logboek): what I did on a visit, in a few sentences with a few photos. A list, newest first, and a page per entry with its own address and link preview. An entry page has a pill back to the logbook and two arrows to the earlier and later entry above the title, and below the photos and the map a block for each of those two, with its date and title. An entry can have a small heatmap of where I worked, made from my GPX track: squares of 4 metres in five shades. The top of the page has "Wanneer ik er was": one row per year with a dot for each visit on its date, its area growing with the length of the visit (the time between the first and last point of its track; a small open dot without a track), each dot a link to the entry; without entries it is not shown. Thin lines separate the months. Below 600 px the year and the number of visits are on a line above the dots, which get the full width and are a third smaller. Below it is a heatmap of all tracks, per year or month (milestone 4). On the page of an entry the photos are shown whole, not as squares: one below the other below 600 px, two next to each other from there, up to 1000 px wide together. Only the newest entry appears on home. I supply the texts: tidying up my notes is fine, adding something I didn't say is not.
- **Background pages** (Beheerplan, Bodem, Water en poelen, Hoogte en planten): they link to each other in the text, also to a heading, and end with "Lees ook" and links to the other three.
- **"Wie woont hier"** (/bewoners): a small choice of the species on the land, from `frontend/public/content/bewoners.md`. Title, introduction, and per group (first: butterflies) a heading with cards: a square photo, the Dutch name, the scientific name small and in italics, and the text. Two cards next to each other on a phone, three from 800 px, the page at most 1000 px wide. Tapping a photo opens it whole and full screen, with swiping through all species on the page. It stays one long page. With more than one group, an overview below the introduction has a tile per group: a small square photo (of its first species with a photo), the name and the number of species ("10 soorten", "1 soort"), all from `bewoners.md`. Tiles are about 72 px high, two next to each other on a phone and three from 800 px; tapping one scrolls to the group. Once the overview is out of view, a round button at the bottom right ("Naar boven") goes back to it. Each group has an address made from its name (/bewoners/hommels-en-wespen, without accents) that opens the page there. The address follows the visitor while scrolling, replacing it, so back leaves the page in one step. A button next to each group heading copies the address ("Link gekopieerd"), or opens the share menu on a phone. Each group has its own link preview ("Vlinders · Wie woont hier · Landje Beesd", "10 soorten die ik op het land heb gezien.", and the photo of the tile, shown whole); `canonical` stays /bewoners and only that is in the sitemap. An unknown group answers with status 404 and shows the page from the top. At the bottom "Alle soorten die ik heb gevonden staan op Waarneming.nl." with links to the species list and the photos there. Without the file only the title and that part are shown.
- **Photo import**: the `import_photos` command, explained in the README. It needs the originals of new photos only. A photo leaves the site only when its block is removed from `content/photos.toml`.
- **"Achtergrond"** (/achtergrond, last item in the menu): a short overview for visitors who want to know more, with links to the management plan, soil and water pages and to other sites. Its text is `docs/achtergrond.md`.
- **Status** (/status): the health card, not in the navigation.

# Milestone 2: "Kaart" (/kaart)
1. **Aerial photo, parcel outline and photo markers.** Photos with a published location appear as markers, grouped when close together. Tapping one opens the photo. A photo with a location links to its spot on the map. Check the background map's licence and show its attribution.
2. **Zones and ponds**, once I supply their shapes as GeoJSON. Tapping one shows its name, a photo and a short text. Also offer them as a plain list. The sections of "Het plan" on mowing, wet parts, ponds and forest then link to their zone.

# Milestone 3: "Wie woont hier" (/bewoners)
The page has species cards with photo, Dutch and scientific name, and a short text (see "What exists"). More groups and species follow. Credit photos that aren't mine.

# Milestone 4: heatmap of the work (done)
- At the top of /logboek, "Waar ik heb gewerkt": the parcel outline with squares of 4 metres in five shades, like the map in a log entry. It adds up the time of all clean tracks in `content/tracks/`, whatever the work: mowing, raking and digging.
- Visitors pick a year (newest first) and then the whole year or one month; only years and months with a track are offered. Months of a year share one scale, the whole year has its own. The scale is capped, so hours of digging on one spot do not make the mowed areas fade.
- `import_photos` calculates it and writes `frontend/public/content/werk.json`. No polygons, no correcting by hand, no database, no API. Without any track nothing is shown.

# Later, only if I ask
A longer story page, log entries linked to mowed areas, before/after photos from fixed points, groundwater readings.
