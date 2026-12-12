# HealthDecode

HealthDecode is a responsive React frontend prototype for explaining medical laboratory reports in plain language. It includes a public marketing surface and a multi-page demo workspace with report upload, sample results, trend comparison, Connect the Dots, glossary search, Ask HealthDecode, settings, and privacy disclosures.

## Prototype boundaries

The app uses local sample data. Demo authentication does not create an account. File selection validates PDF, JPG, and PNG files locally, but it does not upload or extract a real report. Ask HealthDecode uses predefined demonstration responses. The UI does not diagnose conditions, recommend treatment, or claim to securely store medical records.

## Project structure

- `src/App.tsx` — route definitions and route-level screens.
- `src/components/ui.tsx` — shared brand, navigation, shell, card, form, status, and feedback components.
- `src/data/sampleData.ts` — illustrative lab results, trends, glossary entries, relationships, FAQs, and demo assistant responses.
- `src/lib/api.ts` — typed seam for future Flask report, report lookup, and question endpoints.
- `src/index.css` — Tailwind layers and the HealthDecode visual token system.
- `src/assets/healthdecode-logo.svg` — project logo source asset.
- `public/manus-routes.json` — managed Preview route manifest.
- `plan.md` — approved implementation and design direction.
- `TODO.md` — acceptance-oriented delivery checklist.

## Run locally

Use Node.js 18+ and pnpm.

```bash
pnpm install
pnpm dev
```

The Vite server runs on port 3000. To create a production build:

```bash
pnpm build
pnpm preview
```

## Flask and MongoDB integration later

Keep the existing page components and replace local reads from `src/data/sampleData.ts` with calls through `src/lib/api.ts`. Set `VITE_API_BASE_URL` to the Flask API origin or proxy path.

A future Flask service can expose endpoints such as:

- `POST /api/reports` — accept a multipart report upload, validate access, queue extraction, and return a report ID plus processing state.
- `GET /api/reports/:id` — return report metadata, extracted parameters, supplied reference ranges, and explanation fields.
- `GET /api/reports` — return the signed-in user's report summaries.
- `POST /api/reports/:id/questions` — generate an answer from the report context and return the source context used for the response.

Use secure, httpOnly session cookies for authentication. Store report metadata and parsed results in MongoDB. Store original files in private object storage rather than in the frontend or a public static folder. Add server-side authorization checks for every report read, update, and delete. Keep the laboratory-supplied reference range alongside each parsed result instead of recomputing it in the client.

When the backend is connected, remove or disable demo labels only for features that are truly implemented. Preserve the educational disclaimer and the distinction between explanation and diagnosis.
