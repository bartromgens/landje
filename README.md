# Landje Beesd

A small website about a piece of land in the Polder over den Graaf, the Netherlands: grassland, ponds and a poplar forest. Django + DRF backend, Angular Material frontend, one container image, built with [gantry](https://github.com/bartromgens/gantry). What it is for and what comes next is in [docs/brief.md](docs/brief.md).

## Local development

Requires uv, Node (version in `frontend/.nvmrc`) and Docker.

```bash
make install
docker compose up -d db
cp backend/config/settings_local.py.example backend/config/settings_local.py
uv --directory backend run python manage.py migrate
uv --directory backend run python manage.py createsuperuser
uv --directory backend run python manage.py runserver
npm --prefix frontend start        # http://localhost:4200, proxies /api to Django
```

After changing the API, regenerate the typed client with `npm --prefix frontend run api`.

## Adding photos

The owner of the land sends photos and texts, and keeps the originals. Whoever adds them, a person or an agent, puts the originals of the new photos temporarily in `content-in/photos/` (JPEG, PNG or WebP), runs the command below and commits the result. Git ignores `content-in/`, because the originals contain exact locations and this repository is public. The originals of photos that are already on the site are not needed.

Captions and settings go in `content/photos.toml`, one block per photo, named after its original file. The file must exist, and everything but the `id` is optional:

```toml
["IMG_1234.jpg"]
id = "0123456789abcdef"   # written by the command, leave it as it is
caption = "A short caption, in Dutch"
alt = "What the photo shows, for people who cannot see it"
show_on_map = false   # leaves the location out, for vulnerable species
in_album = false      # keeps the photo out of the album (/fotos), not out of log entries or the home page
```

For a new photo, write the block without `id`, or no block at all: the command adds what is missing and keeps your comments and order. The `id` is what ties the block, and so the file name, to the web images in the repository.

The photos on the home page go in `content/home.toml`, in the order you want:

```toml
overview = "IMG_1200.jpg"
highlights = ["IMG_1234.jpg", "IMG_1250.jpg"]
# The photos in the block "Wie woont hier", in this order.
residents = ["IMG_1260.jpg", "IMG_1261.jpg", "IMG_1262.jpg", "IMG_1263.jpg"]
```

The home page ends with a block that links to [Wie woont hier](#wie-woont-hier): the number of species and four small square photos from `residents`. The photos are cut from the middle and may have `in_album = false`; without the list the block has no photos. `import_photos` counts the species in `bewoners.md` and writes the number to `photos.json`, so it is never typed. Without `bewoners.md` the block is not shown.

Then run this, read the warnings and commit your changes in `content/` and the result in `frontend/public/content/`:

```bash
uv --directory backend run python manage.py import_photos
```

Run it after every change in `content/`: captions, alt texts, `show_on_map`, `in_album`, `home.toml`, `previews.toml` and the logbook. It needs no original for that and gives the same result every time. Do not edit `photos.json`, `logboek.json` or the other files it writes by hand; the tests fail when running the command would change them. `plan.md` and `bewoners.md` in `frontend/public/content/` are not made by the command.

What only the original knows (date, location, colour and sizes) is taken from `photos.json` for a photo that is on the site. So turning `show_on_map` off removes the location from the repository's current files, and it cannot come back without the original. Photos keep their place in the order; a new photo comes after the photos of the same date that were already there.

To remove a photo, remove its block from `photos.toml` (and its original from `content-in/photos/`, when it is there). The command names what it removed. A missing original never removes a photo. The command stops while the photo is still used on the home page, in the logbook, in `plan.md`, `bewoners.md` or as a link preview.

The web images contain no metadata. A location is only published when it is inside the outline and `show_on_map` is not off. Only new photos are converted. After changing the size or quality of the web images, run with `--all`: that converts every photo again, so it needs all originals, and it names the missing ones. Browsers keep a web image for a year under its name, which holds the photo and the width but not the quality, so a visitor may keep seeing the old quality.

The command also writes the average colour of each photo to `photos.json`; the site shows it while the photo loads. The HTML of `/` preloads `photos.json` and the overview photo (`backend/api/preload.py`).

## Adding a logbook entry

Write a Markdown file named after the date in `content/logboek/`, such as `2026-10-30.md`; that name is also the address, `/logboek/2026-10-30`. For a second entry on one day, add a word: `2026-10-30-avond.md`.

```markdown
# Title

What I did, in a few sentences. An empty line starts a new paragraph.

![](IMG_1234.jpg)

![](IMG_1250.jpg)
```

The photos are the names of blocks in `photos.toml` (the file names of the originals), new or already on the site, in the order you want; captions and descriptions come from `photos.toml`. The first photo also shows in the list and in link previews. A photo without a date of its own, such as one saved from Strava, gets the date of the entry. Run `import_photos` as above: it stops when a photo is neither in `photos.toml` nor in `content-in/photos/`. The repository is public, so keep drafts in `content-in/`.

To show where you worked, put the GPX track of the visit in `content-in/tracks/` and add `![](2026-10-30_raking.gpx)` to the entry. The site then shows a small map with darker squares where you were longest. A track that is already in `content/tracks/` can be named the same way. The import puts a clean copy of the track in `content/tracks/`, for you to commit: only positions inside the outline of the land, with their times. The way there, heart rate and everything else in the file are left out. The copy is all that later imports need. The original can still hold your heart rate, so remove that before you share it with anyone.

Above it, `/logboek` shows "Wanneer ik er was": one row per year with a log entry (newest first) and a dot for each visit on its date, on one axis from January to December. The area of a dot grows with the length of the visit, which is the time between the first and last point of its clean track; an entry without a track gets a small open dot. Each dot links to its entry, and hovering or focusing shows the date, title and length. `import_photos` writes the length in minutes as `minutes` for each entry in `logboek.json` (`null` without a track). Without any entry the picture is not shown.

The top of `/logboek` also has a heatmap, "Waar ik heb gewerkt", made from all the clean tracks in `content/tracks/`, mowing, raking and digging alike. Each square of 4 metres adds up the time of all tracks in the chosen period. A visitor chooses a year (newest first) and then the whole year or one month; only years and months with a track are offered. The months of a year share one scale, so they can be compared, and the whole year has its own. The scale is capped: a few squares where you dug for hours get the darkest shade, but do not make the mowed areas fade. `import_photos` writes the result to `frontend/public/content/werk.json`, to commit with the rest. A new entry with a track therefore updates the map by itself, and without any track the map is not shown.

## Link previews

What WhatsApp and other apps show of an address is in the HTML itself (`backend/api/link_previews.py`). The home page has its preview in `frontend/src/index.html`. A logbook entry shows its date and title, first paragraph and first photo. The other pages are in `content/previews.toml`:

```toml
["/plan"]
title = "Het plan"
text = "Wat ik met het landje wil, en hoe ik dat doe."
photo = "IMG_1234.jpg"
```

`import_photos` makes the images from it, cut from the middle to 1200 x 630, and writes them with `previews.json` to `frontend/public/content/`. It stops when a photo does not exist. The groups on "Wie woont hier" get their previews from `bewoners.md` ([Wie woont hier](#wie-woont-hier)). Other addresses keep the general preview.

## Text without JavaScript

Many AI services and some search engines do not run scripts. So the HTML of each public page has its heading and text, and links to all pages, inside `<app-root>` (`backend/api/page_text.py`). The app replaces it when it starts. With scripts on it is hidden, so nothing flashes or jumps; without them it shows, in the colours and fonts of the site (`.page-text` in `frontend/src/styles.scss`).

It is made from the same files as the app reads, once per page, so no text is typed twice. The short texts that are not documents, the plan, the species or the logbook are in `frontend/public/content/`:

- `home.md`: the home page;
- `boven.md`: "Het land van boven";
- `hoogte-kort.md`: the short part on the height on `/plan`;
- `hoogte.md`: the page "Hoogte en planten";
- `waarneming.md`: the end of "Wie woont hier".

They have a `##` heading and paragraphs, which may have links written as `[text](/plan/water)` or `[text](https://…)`, and no other Markdown. A `---` line sets apart what the page shows further down. The app builds these files in, so a change shows after the next deploy.

For the documents in `docs/`, the build copies each file to `media/` (`loader: 'file'` in `app.routes.ts`), where the backend reads it. Paragraphs that start with `[BART:` are left out everywhere.

## Search engines

The pages in `content/previews.toml`, the home page and the logbook entries are the public pages. A new page needs an entry there, or it answers with status 404, and one in `frontend/public/content/menu.json`, the menu order of the app and of the links in the HTML. `/sitemap.xml` is made from the same lists, and each public page names its official address on `https://landjebeesd.nl`. `/login`, `/status` and addresses that do not exist get `noindex`. `/robots.txt` is `frontend/public/robots.txt`.

## The plan

The text of `/plan` is in `frontend/public/content/plan.md`: a title, `##` sections and paragraphs. A section can have one photo, written as `![description](photo ID)`, with an ID from `photos.json`.

## Wie woont hier

The text of `/bewoners` is in `frontend/public/content/bewoners.md`: a `#` title, an introduction, `##` groups and `###` species. Adding a species or a group only takes editing that file:

```markdown
## Vlinders

### Argusvlinder

*Lasiommata megera*

![What the photo shows, for people who cannot see it](37e516bfa89721ee)

Why it is here, in one or more paragraphs.
```

The scientific name is in italics, and the photo has an ID from `photos.json`. A new photo is added first, as in [Adding photos](#adding-photos); with `in_album = false` it stays out of `/fotos`. Cards cut the photo to a square from the middle, so check that the animal stays in view. An ID that does not exist leaves out only the photo, and the tests fail on it. Run `import_photos` after every change in this file, also without new photos: it counts the species for the home page and makes the link previews of the groups.

With more than one group, the top of the page has a tile for each: the photo of its first species that has one, its name and its number of species. Once the tiles are out of view, a button at the bottom right goes back to them.

Each group has an address made from its name, in lower case, without accents and with hyphens for spaces: `/bewoners/hommels-en-wespen`. It opens the page at that group, the address follows the visitor while scrolling, and the button next to a heading shares or copies it. Renaming a group changes its address, and the old one answers with status 404. The link preview of a group has the title "Vlinders · Wie woont hier · Landje Beesd", the number of species, and the photo of its tile: shown whole on a blurred copy of itself, so no animal is cut off. `import_photos` writes these to `previews.json` and `previews/`. `canonical` is `/bewoners`, and the sitemap lists only that.

## The land from above

The first section of `/plan`, "Het land van boven", has an aerial photo and a height map in the same crop, a slider between them and a checkbox for the trees. One command downloads the source data and writes the web images, so the site itself loads nothing from other servers:

```bash
uv --directory backend run python manage.py fetch_relief
```

It crops to the outline in `content/parcel.geojson` plus 10 metres, in RD New (EPSG:28992), and writes `luchtfoto.webp`, `hoogte.webp`, `bomen.webp` (transparent) and `boven.json` (size and legend colours) to `frontend/public/content/boven/`. Commit them. The data comes from PDOK:

- the aerial photo, from the WMS `https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0`, layer `2026_orthoHR` (8 cm);
- the ground level without trees and buildings (`dtm_05m`) and the surface with them (`dsm_05m`), from the AHN WCS `https://service.pdok.nl/rws/ahn/wcs/v1_0`.

The height map goes from blue (about 0 m NAP) through green (+0.4) to orange and red (+0.7 and higher), with light hill shading; the colours are `LEGEND` in `backend/photos/relief.py` and the page reads them from `boven.json`. A cell is a tree when the surface is more than 2 metres above the ground and it is inside the outline; small gaps in the ground level under the trees are filled first. Everything outside the outline is faded, with a thin white line along it. The command changes nothing when a download fails. Run it again when a newer aerial photo or AHN is out: change `WMS_LAYER` in `relief.py` for a new year, and the credit in `land-from-above.html`.

### The height profile

Below it, "Een paar decimeter maakt het verschil" is a short section with one greppel enlarged and its plants. It links to the page "Hoogte en planten" (`/plan/hoogte`), which has the full text and draws the height of the grassland from ditch to ditch. The same command writes `profiel.json` next to the pictures: one height (metres NAP, from `dtm_05m`) every 0.5 m from A (139623.2, 436784.8) to B (139709.7, 436817.5) in RD New, each the median over 1.5 m on both sides of the line, along the greppels. Where all those cells are empty, as in the water of the ditches, the value is `null`. The line is `PROFILE_FROM` and `PROFILE_TO` in `relief.py`. The page finds the ditches, greppels and ridges in these heights itself (`height-profile/profile.ts`) and draws the ditches flat, without a depth. The pond is a sketch, and the places of the plants are set in `height-profile/drawing.ts`. The enlarged greppel is `plan/greppel/`, used by both pages. Without `profiel.json` only the text is shown.

## The documents

`/achtergrond` is the page that leads to those three and to other sites; add links by editing `docs/achtergrond.md`. `/achtergrond`, `/plan/beheerplan`, `/plan/bodem` and `/plan/water` show the files in `docs/` themselves: edit the Markdown and the page follows with the next deploy. Paragraphs written as `[BART: ...]` are open questions and stay off the page. A new document needs a route in `frontend/src/app/app.routes.ts`, its name in the `Dockerfile` and in `DOCUMENTS` in `backend/api/page_text.py`.

## Links between the background pages

In `docs/`, link to another document by its file name, such as `[water](water.md)`, and to a heading in it with `#` and the heading's id: `[poelen](beheerplan.md#44-poelen)`. The id is the heading in lower case, without accents and punctuation, with a hyphen for each space (`6.3 Kweekbed` is `63-kweekbed`). Such links also work on GitHub. The page on height and plants has no file: link to `/plan/hoogte`, which only works on the site. In a template, write `<a routerLink="/plan/beheerplan" fragment="63-kweekbed">`. The tests fail on a link in the documents or on that page to a page or heading that does not exist, so a renamed heading shows up there.

"Lees ook" at the bottom of these pages comes from `frontend/src/app/read-also/background-pages.ts`; add a new page to that list.

## Checks

```bash
make fix     # format and autofix
make check   # lint and types
make test    # unit and integration tests, diff coverage; starts the database if needed
make e2e     # Playwright against the full Compose stack
```
