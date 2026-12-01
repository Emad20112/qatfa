# Task: Analyze Project Documentation and Prepare a MapLibre Integration Plan

Act as a Senior Software Architect, Flutter Engineer, Backend Engineer, and GIS/Maps Integration Specialist.

Your task is to deeply analyze the existing project documentation and prepare a comprehensive implementation plan for integrating a maps system into the project.

**IMPORTANT: This task is ANALYSIS AND PLANNING ONLY. DO NOT IMPLEMENT ANYTHING.**

## 1. Source of Truth — Project Documentation

Before making any recommendations or architectural decisions:

1. Thoroughly inspect the project's `docs/` directory and all relevant documentation files.
2. Identify the actual project requirements, business workflows, user roles, and existing architectural decisions related to maps, locations, addresses, delivery, stores, drivers, and geographic data.
3. Inspect relevant existing architecture documentation, ADRs, API specifications, database schemas, and implementation plans.
4. Examine the existing codebase only as needed to understand the current implementation and identify gaps between the documented requirements and the actual system.
5. Reference the exact documentation files and sections supporting your findings.

**Critical rules:**
- Project documentation is the primary source of truth.
- Do not base the implementation plan on assumptions, generic marketplace requirements, or suggestions from previous conversations.
- Do not invent features that are not required by the documentation.
- Do not assume that a feature is required merely because it is common in delivery or marketplace applications.
- If documentation is incomplete, contradictory, or ambiguous, explicitly identify the issue instead of making an arbitrary decision.
- Distinguish clearly between documented requirements, existing implementation, identified gaps, and recommendations.

## 2. Mandatory Maps Technology Decisions

The maps system will use the following technology direction:

### Map Rendering
- **MapLibre** as the map rendering engine.
- MapLibre Flutter SDK for the Flutter application.
- Vector Tiles as the map data delivery format.

### Map Data
- **OpenStreetMap (OSM)** as the geographic data source.

### Vector Tile Providers
Evaluate these two providers:
- Geoapify
- MapTiler

Compare their suitability for this specific project based on:
- Free-tier availability and limitations.
- Whether registration requires a credit/debit card.
- Vector Tiles availability.
- Arabic language support.
- Coverage and geographic data quality in Yemen.
- Usage restrictions and attribution requirements.
- Commercial production usage.
- API key restrictions and security.
- Scalability and potential future costs.
- Offline map capabilities and licensing restrictions.

Do not arbitrarily select a provider before comparing both options.

If information is uncertain or may have changed, verify it using official provider documentation and pricing pages.

### Arabic Language Requirement

The map must display Arabic labels by default.

Investigate and document:
- Arabic map labels for cities, neighborhoods, streets, and places.
- Arabic font and glyph rendering requirements.
- Right-to-left considerations.
- Whether the selected Vector Tiles actually contain Arabic names.
- How to handle missing Arabic labels or geographic data.
- Whether language switching to English is supported or required by the project documentation.

**Important:** Changing the map language does not guarantee that every street or neighborhood will have an Arabic name. Account for the actual availability of Arabic geographic data in Yemen.

## 3. Analyze the Existing Project Architecture

Determine how the maps integration should fit into the existing architecture without introducing unnecessary dependencies or architectural changes.

Inspect and report:

### Flutter Application
- Existing state-management approach.
- Current architecture and feature/module organization.
- Existing location and permission handling.
- Existing packages related to maps, GPS, geolocation, and addresses.
- Existing UI/UX conventions and Arabic RTL implementation.
- Performance constraints and supported platforms.

### Backend
- Existing backend architecture and API conventions.
- Existing location-related endpoints.
- Whether the backend needs to communicate with Geoapify or MapTiler.
- Which operations should happen on the client and which must happen on the backend.
- API key protection and rate-limiting requirements.

### Database
- Existing database structure and location-related tables.
- Existing coordinate and address fields.
- Appropriate geographic data types and coordinate representation.
- Required indexes and geographic queries, if applicable.
- Whether PostGIS is already available or actually needed.

Do not propose replacing existing infrastructure unless the documentation establishes a real need.

## 4. Identify Required Maps Capabilities

Extract the actual maps-related requirements from the documentation.

For each identified capability, document:

- Requirement description.
- Related user role.
- Relevant user workflow.
- Required frontend functionality.
- Required backend functionality.
- Required database changes.
- Required external services/APIs.
- Dependencies and prerequisites.
- Acceptance criteria.

Do not assume all common mapping features are required.

If a potentially useful feature is not documented, list it separately as an optional recommendation rather than adding it to the implementation scope.

## 5. Prepare a Phased Implementation Plan

After completing the analysis, prepare a detailed implementation plan.

The plan should include:

1. Current-state analysis.
2. Maps architecture and integration design.
3. Vector Tile provider evaluation and selection criteria.
4. Flutter MapLibre integration.
5. Arabic labels and localization.
6. Location and permission management, if required.
7. Address search and geocoding, if required.
8. Routing and distance calculations, if required.
9. Backend integration, if required.
10. Database changes, if required.
11. Security and API key management.
12. Performance and bandwidth optimization.
13. Testing and validation.
14. Deployment and production configuration.

Only include phases that are justified by actual project requirements.

For every phase, specify:
- Objectives.
- Files and modules likely to be affected.
- Dependencies.
- Implementation tasks.
- Potential risks.
- Testing requirements.
- Completion criteria.

Do not invent exact file paths before verifying the existing project structure.

## 6. Performance and Network Considerations

The application must be designed with attention to weak internet connections and devices with limited resources.

Analyze:
- Vector Tile loading and caching.
- Network request optimization.
- Appropriate zoom-level handling.
- Avoiding unnecessary tile requests.
- Efficient marker and annotation rendering.
- Memory consumption.
- Offline support feasibility and licensing.
- Appropriate caching strategies.
- Minimizing unnecessary backend and external API requests.

Do not assume offline functionality is required unless supported by project documentation. If it is not documented, identify it as an optional architectural consideration.

## 7. Security, Cost, and Provider Constraints

Prepare a practical evaluation of the selected technology direction.

Include:
- API key exposure risks.
- Application restrictions.
- Backend proxy requirements, where appropriate.
- Rate limiting.
- Usage quotas.
- Free-tier limits.
- Commercial usage terms.
- Attribution requirements.
- Potential costs when the application grows.
- Provider migration considerations.

Do not claim that a service is completely free or unlimited without official documentation supporting that claim.

## 8. Required Documentation Deliverable

Prepare a structured Markdown implementation plan inside the existing `docs/` directory.

Before creating a new file:
- Inspect existing documentation naming conventions.
- Avoid duplicating existing plans.
- Use an appropriate filename consistent with the repository conventions.
- Preserve existing documentation.
- Do not modify unrelated documentation.

The plan must include references to the original project documents that justify each major requirement.

## 9. Final Report — STOP AND WAIT FOR MY APPROVAL

Once the analysis and planning are complete, DO NOT start implementation.

Present a final report containing:

1. Summary of the documented maps requirements.
2. Documentation files examined.
3. Current implementation status.
4. Missing functionality and identified gaps.
5. Recommended architecture using MapLibre, Vector Tiles, and OpenStreetMap.
6. Geoapify vs MapTiler comparison.
7. Arabic language implementation strategy.
8. Required Flutter, backend, and database changes.
9. External accounts, API keys, services, and configurations we need.
10. Expected costs and free-tier limitations.
11. Implementation phases and dependencies.
12. Technical risks and unresolved questions.

### Most Important: Tell Me What We Need Before Implementation

Provide a dedicated section titled:

**"What We Need Before Starting Implementation"**

List everything that requires my preparation or decision, such as:

- Accounts we need to create.
- Provider selection (Geoapify or MapTiler), if a decision is required.
- API keys and configuration values.
- Required environment variables.
- Required platform configurations.
- Required architectural decisions.
- Any missing information or decisions that only I can provide.

For every item, explain:
- Why it is needed.
- Whether it is mandatory or optional.
- At which implementation phase it will be needed.
- Whether it involves a financial commitment.

If there are multiple viable choices, explain their trade-offs and recommend one based on the actual project requirements.

**Do not ask me to provide information that already exists in the project's documentation or codebase.**

## 10. Execution Restrictions

- Analysis and planning only.
- Do not write implementation code.
- Do not install packages.
- Do not modify application source code.
- Do not change database schemas or migrations.
- Do not create API keys or external accounts.
- Do not modify environment variables.
- Do not deploy anything.
- Do not commit or push changes.
- Do not start any implementation phase.

Your task is to thoroughly understand the project, prepare a technically sound and documentation-driven implementation plan, identify everything we need, present your findings, and **wait for my explicit approval before proceeding with any implementation.**