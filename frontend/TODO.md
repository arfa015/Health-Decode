# HealthDecode TODO

## Build the public product surface
- [x] Create a responsive landing page with HealthDecode branding, Home/Features/How It Works/About/Login navigation, the heading “Understand Your Health Reports. Not Just the Numbers.”, supporting copy, Analyze My Report and Explore Features CTAs, a realistic dashboard preview, features, three-step workflow, benefits, privacy/security copy, FAQ, footer navigation, and a medical disclaimer.

## Build demo authentication and the authenticated shell
- [x] Create login and registration screens with the required fields, password visibility controls, validation, remember-me and forgot-password affordances, and a clearly labeled demo-login experience.
- [x] Create a responsive authenticated sidebar with Overview, Analyze Report, My Reports, Health Trends, Connect the Dots, Medical Glossary, Ask HealthDecode, Settings, and Logout navigation.

## Build the report workflow
- [x] Create the dashboard with a personalized welcome, upload card, report count, recent reports, glossary shortcut, recent result cards, trend preview, Connect the Dots shortcut, and educational reminders using marked demonstration data.
- [x] Create report upload with drag-and-drop styling, PDF/JPG/PNG validation, filename and file-size display, progress state, remove/replace actions, sample-report loading, summary state, and explicit no-backend disclosure.
- [x] Create report results with the requested four illustrative values, counts for in-range/out-of-range values, search/filter controls, status indicators, and expandable explanations covering measurement, plain English, purpose, and relationship to the supplied range.

## Build the signature learning tools
- [x] Create Connect the Dots with connected Haemoglobin, RBC, MCV, and MCH nodes; selection details; relationship explanations; and a visible educational-association disclaimer.
- [x] Create Health Trend Tracker with report/date selection, parameter selection, date filters, line chart, previous/current comparison, and neutral change language that does not label health as improving or worsening.
- [x] Create a searchable Medical Glossary with the specified terms, category filters, alphabetical browsing, and definition/simple explanation/purpose/related-parameter details.
- [x] Create Ask HealthDecode with suggested questions, chat history, message input, send behavior, and predefined demonstration responses clearly labeled as prototype content.

## Build privacy and regional language UI
- [x] Create Settings and Privacy with profile information, English/Kannada/Hindi selection, notification controls, privacy controls, delete report/account affordances, and logout.
- [x] Keep healthcare safety language visible: supplied reference ranges vary, sample data is illustrative, and the product is educational rather than diagnostic or treatment software.

## Make the prototype production-shaped
- [x] Keep components reusable and organize code under components, pages, layouts, assets/data, and hooks/lib seams.
- [x] Add a complete `public/manus-routes.json` route manifest and keep browser navigation working on all requested routes.
- [x] Register diagnostics, resolve actionable source issues, run a production build, verify route manifest HTTP 200, start the managed dev command, and save the completed implementation as a checkpoint.
