# IIC Report Builder

A browser app for writing IIC 8.0 activity reports on the official template (Amrita Vishwa Vidyapeetham, Coimbatore). You fill in a form; the page next to it shows the report as it will print. You download it as a PDF or a Word document.

## Run it

- Double-click `IICReportBuilder.bat`, or run `npm run dev`. It opens http://localhost:8510.
- `npm test` runs the unit tests (dates, names, writing checks, layout, geotag detection, Word export).
- `npm run build` writes a static site to `dist/`. It works from any folder or a GitHub Pages path, because routes use `#/…` and assets are relative. Serve it with `npm run preview` (opening `index.html` from disk does not work, because browsers block module scripts on `file://`).

## What it does

- **13 template sections in order:** session details, objective, speakers, description, participants, highlights, outcome, KPI, feedback, organising team, photos, social media, attendance. You can also add your own sections (a table, points or text) after any of them.
- **Dropdowns** for the portal fields (category, led by, theme, level, mode, platform), plus quarter, salutation, year, programme and type of IP. Title and venue offer suggestions as you type.
- **Formatting is done for you:** dates come out as `13 - AUG - 2026`, durations as `3 Hours (9:00 AM – 12:00 PM)`, and the venue gets the campus name. The file name is `Q4 <Title>_Final`.
- **Checks**
  - *Missing:* required fields, photo count and geotag, social posts, attendance, leftover `<placeholders>`.
  - *Writing* (offline, with one-click fixes): spacing, capitals, salutations, repeated words, this/these agreement, Amrita/IIC spellings, British or US spelling, list full stops.
  - *Grammar* (optional): LanguageTool. Only the report text goes to languagetool.org, and only when you press **Check grammar**.
- **Photos:** compressed in the browser. GPS data in a photo ticks "Geotagged" automatically.
- **Attendance:** uploaded PDFs are added to the end of the downloaded PDF, page for page. In the Word file they appear as page images.
- **Saving:** everything is kept in this browser (IndexedDB) as you type. To move a report to another computer or a teammate, use **Download → Draft file** (`.iicreport.json`, with the photos inside) and then **Open draft file**.

## How it is built

Vite + React 19 + TypeScript + Tailwind CSS 4, with motion for transitions and zustand for state.

`src/model/doc.ts` turns a report into a list of neutral blocks. Three writers walk that same list, so the three outputs cannot drift apart:

- `src/preview/Sheet.tsx`: the live page
- `src/export/pdf.ts`: pdfmake, with Carlito embedded (same metrics as Calibri)
- `src/export/docx.ts`: docx.js, Calibri, page and table sizes taken from the template

The template's measurements are US Letter, 0.5in/0.625in margins, label column 2405:8035 shaded `E7E6E6`, 15 pt title, 14 pt headings and 11 pt body.

Assumption: the IIC year is taken to start in September (Q1 Sep–Nov, Q2 Dec–Feb, Q3 Mar–May, Q4 Jun–Aug). It only drives the suggested quarter; you can always pick another one.

## Publish

Live at https://rohith-kumar-ss.github.io/iic-report-builder/ (repo `Rohith-Kumar-SS/iic-report-builder`: `main` = source, `gh-pages` = built site). After committing changes, run `python deploy/deploy.py`. It tests, builds, pushes both branches and makes sure Pages is on.
