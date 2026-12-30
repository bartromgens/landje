# Context
Land Kooiweg, Polder over den Graaf, the Netherlands. About 2 hectares, mine since 2021: half grassland, half thin poplar forest. It was horse pasture. I mow the grassland by scythe, in patches, to get more flowers and wildlife. The wet ditches stay unmown, I dig ponds, and the forest is left to rewild.

Audience: friends and family, mostly on phones, who want to see pictures, get a feeling for the place and follow what I do. I add content at home, not in the field.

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

# Photos and location
- Read location and date taken from each photo's EXIF and keep them as data, so photos can appear on the map.
- The resized web images themselves contain no metadata; the site uses the stored data.
- Publish a location only if it is inside the parcel outline. Otherwise keep the photo, leave out the location and warn me. Without an outline, publish no locations.
- Each photo has a "show on map" setting, on by default. I turn it off for the heikikker (moor frog) and other vulnerable species. When it is off, the location is in no public file or API response.

# Milestone 1: something worth sharing
Content lives in the repo. I put source material in `content-in/` (gitignored): photos, captions, texts, GeoJSON.

1. **Photo processing.** A backend Python function that reads location and date, then rotates, resizes and removes metadata. A command runs it on `content-in/` and writes the web images plus a data file. Milestone 2 reuses the function. Test photos with a location, without one, and with one outside the parcel.
2. **Public shell and home.**
   - Home has three parts and nothing else besides the navigation: one large overview photo with the title, the home text below, and a grid of highlight photos.
   - Highlights are flowers, animals, and overviews of the grassland and the forest, with short captions. Tapping one opens it full screen. The selection and order come from a data file.
   - Move the scaffold's health card to /status and keep its smoke test.
   - Put default link-preview tags in index.html, because WhiteNoise serves `/` directly.
3. **"Het plan"** (/plan).
   - The plan text below, from a Markdown file, in short sections, each with a photo when I supply one.
   - The sections on mowing, wet parts, ponds and forest link to that zone on "Kaart" once it exists.
   - Show docs/beheerplan.md at /plan/beheerplan, and the soil and water documents it links to at /plan/bodem and /plan/water, with a table of contents and tables that work on a phone, linked at the bottom of /plan.
4. **"Kaart"** (/kaart).
   - Aerial photo with zones and ponds from GeoJSON. Tapping one shows its name, a photo and a short text.
   - Photos with a location appear as markers, grouped when close together. Tapping one opens the photo.
   - Check the background map's licence and show its attribution. Also offer the zones and ponds as a plain list.
5. **"Wie woont hier"** (/bewoners). Species cards with photo, Dutch and scientific name, and why it is special here. Link to Waarneming.nl for the full list. Credit photos that aren't mine.

# Milestone 2: photos and log
Content lives in the database.

1. **Photo storage.** A named volume on `web`, writable by the non-root user, that survives container replacement. Django serves `/media/`; exclude it from the SPA catch-all. The conformance check must still pass.
2. **Log entries in admin.** Date, title, text, type of work, slug, published flag, and several photos with caption and order, uploaded on one page. I can see and correct each photo's location and date. Don't keep originals. The public API returns published entries only.
3. **"Foto's"** (/fotos).
   - Bulk upload in admin, with or without a log entry, with date, caption and published flag.
   - Public page by year and season, with captions and full-screen swiping. A photo with a location links to its spot on "Kaart", and uploaded photos appear there too.
   - Never show photos of unpublished entries.
   - I can mark a photo as a highlight for home and set its order. Move the existing highlights over.
4. **"Logboek"** (/logboek). A list with the first photo of each entry, and a page per entry. Log entries don't appear on home.
5. **Link previews per entry.** Title, description and first photo in the served HTML, escaped. Drafts reveal nothing.

# Milestone 3: mowing map. Don't build yet, but don't block it
- I upload GPX tracks of areas I scythed in admin. They become polygons that I check and can correct before publishing.
- Visitors pick a year, play through the season, see areas coloured by month, and see how often each spot was mowed.
- Never expose raw tracks or times of day.
- Still open: whether tracks follow the edge of an area or the mowing itself. Ask me for sample files first.

# Later, only if I ask
A longer story page, log entries linked to mowed areas, before/after photos from fixed points, relief map, groundwater readings.

# Home text (Dutch, use as is)

# Landje Beesd

Een stuk grasland en een populierenbos in de Polder over den Graaf, waar de natuur de ruimte krijgt.

Vroeger liepen hier paarden. Sinds 2021 is het van mij. Het grasland maai ik met de zeis, steeds een stukje, zodat er altijd iets blijft bloeien en dieren kunnen schuilen. Ik graaf poelen voor kikkers en libellen. Het bos laat ik zijn gang gaan.

Mijn doel is een plek met veel inheemse bloemen en een rijk leven van insecten en spinnen. Daar hebben ook kikkers, vogels en andere dieren wat aan.

# Plan text (Dutch, use as is)

# Het plan

## Het doel: veel bloemen en insecten
Ik wil veel inheemse bloemen en een rijk leven van insecten en spinnen: bijen, hommels, vlinders, libellen, sprinkhanen en meer. Daar profiteren ook kikkers, vogels en andere dieren van. Het gaat me niet om een zo lang mogelijke plantenlijst of een perfect plaatje. Belangrijker is dat er het hele seizoen iets bloeit, en dat er afwisseling is: kort en hoog, nat en droog, open en ruig.

## Maaien met de zeis, stukje voor stukje
Van half mei tot en met september maai ik de hogere delen van het grasland, elke week een stuk. Zo krijgen bloemen meer licht en blijft er altijd ergens iets staan. Met een zeis kan ik om een mooie plant heen maaien.

## De natte delen met rust laten
In de lage, natte stroken maai ik niet. Daar groeien moerasspirea, valeriaan en kattenstaart, en vinden dieren beschutting.

## Poelen graven
In de lage delen graaf ik poelen, met diepe en ondiepe stukken. Inmiddels zijn er vier. In een droge zomer is het diepste deel een toevluchtsoord voor kikkers en andere waterdieren.

## Hopen laten liggen
Van het gemaaide gras maak ik grote hopen. Dat ziet er rommelig uit, maar in 2026 zat er een nest boomhommels in.

## Nieuwe bloemen een kans geven
In een dichte grasmat kan zaad moeilijk kiemen. Daarom maak ik hier en daar een klein stukje grond open en zaai ik het in, het liefst met zaad van het land zelf. Met knoopkruid is dat al gelukt.

## Het bos zijn gang laten gaan
In het populierenbos doe ik niets. Ik ben benieuwd wat er vanzelf gebeurt.

## Geduld
Dit gaat jaren duren, en soms ziet het er vooral rommelig uit. Dat hoort erbij. Ik houd bij welke soorten ik tegenkom, en zo zie ik langzaam wat er verandert.
