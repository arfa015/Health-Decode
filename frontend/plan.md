# HealthDecode implementation plan

## Product scope
HealthDecode is a responsive healthcare education prototype that translates sample laboratory values into plain-language explanations. The frontend will include the public landing page, demo authentication, dashboard, report upload flow, results explorer, Connect the Dots, Health Trend Tracker, Medical Glossary, Ask HealthDecode, and Settings/Privacy.

All local interactions are prototype behavior. Sample report data, predefined assistant answers, mock processing states, and demo authentication are labeled in the UI. No diagnosis, treatment, storage, PDF extraction, or real AI connection is implied.

## Implementation approach
- Use a Vite-powered React + TypeScript app with React Router for route-level navigation.
- Use Tailwind CSS for the visual system, with a small CSS token layer for the brand palette, shadows, gradients, and responsive details.
- Use Lucide React for interface icons and Recharts for trend visualization.
- Keep data in `src/data` so Flask/MongoDB integration can later replace local modules behind API services without rewriting page components.
- Use a shared application shell with a responsive sidebar, mobile header, public header, cards, buttons, status badges, and alert/disclaimer patterns.
- Make every requested interaction local and visible: upload validation and progress, expandable result rows, glossary search/category filters, trend/test selection, Connect the Dots node selection, demo chat responses, auth form validation, language selector, and confirmation dialogs.
- Serve `public/manus-routes.json` with the complete route manifest before starting the dev server.

## Design direction
Three possible styles were considered:
- Clinical editorial workspace: 0.04 — a calm, documentation-led interface with strong reading rhythm.
- Soft diagnostic canvas: 0.07 — a bright blue/teal SaaS dashboard with lightweight data visualizations.
- Night-shift command center: 0.03 — a dark, high-contrast operations product.

Chosen style: **Soft diagnostic canvas**.

### Design movement
A polished health-tech SaaS language influenced by modern clinical documentation tools: measured, airy, data-literate, and approachable.

### Core principles
1. Put the interpretation beside the number so the user never has to decode context alone.
2. Use status colors as quiet signposts, paired with words and explanations.
3. Keep education visible and diagnosis absent.
4. Make every complex feature feel like a guided workspace rather than a dense report.

### Color philosophy
The interface uses paper-white surfaces and a cool slate canvas to reduce visual noise around medical data. Cobalt blue carries action and trust. Teal marks learning and relationships. Warm amber is reserved for values outside the supplied range. Navy text creates a reliable reading anchor.

### Layout paradigm
A left-rail workspace anchors authenticated pages, with a slim content column and wide breathing room for charts and explanatory cards. Public pages use offset sections, floating dashboard previews, and soft horizon shapes rather than centered marketing grids.

### Signature elements
- A cobalt-to-teal “decode” gradient used only for primary moments and feature accents.
- Tiny “plain English” labels that turn data cards into reading cues.
- Connected-dot motifs in the relationship and trend features, used as a consistent brand signature.

### Interaction philosophy
Interactions should reveal context without surprise. Expanders open explanations in place. Filters update immediately. Upload states show a clear progression. Demo-only behavior is disclosed at the point of use.

### Animation
Use short opacity and translate transitions for page entry and card reveal. Keep data changes instantaneous. Use a slow, subtle pulse only for the upload processing indicator and selected relationship nodes. Avoid decorative motion that competes with health information.

### Typography system
Use Inter for all UI text. Headlines are compact and slightly tight. Body copy uses a relaxed line-height for accessibility. Labels are uppercase only for small metadata and use letter spacing sparingly. Numeric results use tabular figures where possible.

### Brand essence
HealthDecode gives people a clearer first read of their lab reports before the next conversation with a clinician. Personality: calm, clear, considerate.

### Brand voice
Headlines are direct and human. CTAs describe the next useful action.

Example lines: “Start with the result you have.” “See the plain-English layer.”

### Wordmark and logo
The mark is a rounded square with two offset “decode” bars: one cobalt and one teal, joined by a small white dot. The wordmark pairs a bold Health with a lighter Decode treatment.

### Signature brand color
Decode cobalt `#2563EB` is the ownable color used for primary action, selection, and the key line in charts.

## Project structure
- `src/components`: shared shell, navigation, cards, badges, charts, upload, and modal components.
- `src/data`: sample reports, glossary entries, relationship nodes, trend data, FAQs, and demo assistant responses.
- `src/layouts`: public marketing layout and authenticated app layout.
- `src/pages`: route-level screens.
- `src/App.tsx`: route definitions and top-level demo state.
- `src/index.css`: Tailwind layers plus the visual token system.
- `public/manus-routes.json`: source route manifest for Preview and publication.

## Backend seam
Future Flask integration should replace the local data modules with a typed API client under `src/lib/api.ts`. The frontend should keep the same response shapes for report summaries, parameters, trends, glossary entries, and chat messages. File uploads should move to a Flask multipart endpoint, report extraction should return a reviewable parsed result, and authentication/session state should be handled by secure server cookies. MongoDB remains the backend persistence layer requested by the product brief.
