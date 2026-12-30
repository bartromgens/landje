# Context
Land Kooiweg, Polder over den Graaf, the Netherlands. About 2 hectares, mine since 2021: half grassland, half thin poplar forest. It was horse pasture. I mow the grassland by scythe, in patches, to get more flowers and wildlife. The wet ditches stay unmown, I dig ponds, and the forest is left to rewild.

Audience: friends and family, mostly on phones, who want to see pictures, get a feeling for the place and follow what I do. The management plan, soil and water pages are for the more curious reader. I add content at home, not in the field: about 10 visits a year, with about 5 photos each.

# Rules
- Site text in Dutch, plain and warm, no jargon. Code, commits and PRs in English.
- Pictures first: a page should work for someone who only looks at the photos.
- Visitor pages and their API endpoints are public and read-only. Only I log in, via Django admin. No login link in the navigation.
- `noindex` for now.
- Never invent facts, texts, species, dates or shapes. Ask me, or leave the part out and list it in the PR.
- Nothing about neighbours, and no recognisable people without their consent.
- Usable at 360 px wide and by keyboard, with alt text on images.
- No PostGIS: store shapes as GeoJSON.
- Every visitor page gets a logged-out smoke test that also passes when there is no content.

# Where the content lives
All content lives in this repository, not in a database: photos, captions, texts, log entries and shapes. I am the only author, and Git gives history and a backup.
- I put original photos in `content-in/photos/` (gitignored). The photo captions and settings, the home page selection and the parcel outline are in `content/`, which is committed. A command turns both into the web images and data files that are committed.
- The repository is public, branches and PRs included. Drafts, original photos and raw GPX tracks stay in `content-in/` and are never committed.
- Changing the size or quality of the web images rewrites all of them and makes the repository grow for good, so do that rarely.

Each text has one copy, so there is nothing to keep in sync. These are my words: change them only when I ask.
- Home text: `frontend/src/app/home/home.html`.
- Plan for visitors: `frontend/public/content/plan.md`.
- Management plan, soil and water: `beheerplan.md`, `bodem.md` and `water.md` in `docs/`.

# Photos and location
- Read location and date taken from each photo's EXIF and keep them as data, so photos can appear on the map.
- The resized web images themselves contain no metadata; the site uses the stored data.
- Publish a location only if it is inside the parcel outline. Otherwise keep the photo, leave out the location and warn me. Without an outline, publish no locations.
- Each photo has a "show on map" setting, on by default. I turn it off for the heikikker (moor frog) and other vulnerable species. When it is off, the location is in no public file or API response.

# What exists
- **Home** (/): one large overview photo with the title, the home text, and a grid of highlight photos, and nothing else besides the navigation. Highlights are flowers, animals, and overviews of the grassland and the forest; I choose them and their order in `content/home.toml`.
- **"Het plan"** (/plan): the plan in short sections, each with a photo when I supply one. The management plan, soil and water documents are at /plan/beheerplan, /plan/bodem and /plan/water.
- **"Foto's"** (/fotos): all photos by year and season, with captions and full-screen swiping.
- **Photo import**: the `import_photos` command, explained in the README.
- **Status** (/status): the health card, not in the navigation.

# Milestone 1: "Logboek" (/logboek)
What I did on a visit, in a few sentences with a few photos.

1. **Entries.** One Markdown file per entry: date, title, short text, and its photos in order. The photos go through the existing import, so they also appear on "Foto's". The build or a test fails when an entry names a photo that does not exist.
2. **Pages.** A list, newest first, with the first photo of each entry, and a page per entry with its own address. Log entries don't appear on home.
3. **Link previews per entry.** Title, description and first photo in the served HTML, escaped.

I supply the texts. You may tidy up my notes, but add nothing I didn't say.

# Milestone 2: "Kaart" (/kaart)
1. **Aerial photo, parcel outline and photo markers.** Photos with a published location appear as markers, grouped when close together. Tapping one opens the photo. A photo with a location links to its spot on the map. Check the background map's licence and show its attribution.
2. **Zones and ponds**, once I supply their shapes as GeoJSON. Tapping one shows its name, a photo and a short text. Also offer them as a plain list. The sections of "Het plan" on mowing, wet parts, ponds and forest then link to their zone.

# Milestone 3: "Wie woont hier" (/bewoners)
Species cards with photo, Dutch and scientific name, and why it is special here. Start with the five to eight species I have a photo of and something to say about. Link to Waarneming.nl for the full list. Credit photos that aren't mine.

# Milestone 4: mowing map. Don't build yet, but don't block it
- I supply GPX tracks of areas I scythed. They become polygons that I check and can correct before publishing.
- Visitors pick a year, play through the season, see areas coloured by month, and see how often each spot was mowed.
- Never expose raw tracks or times of day.
- Still open: whether tracks follow the edge of an area or the mowing itself, and whether this needs a database. Ask me for sample files first.

# Later, only if I ask
A longer story page, log entries linked to mowed areas, before/after photos from fixed points, relief map, groundwater readings.
