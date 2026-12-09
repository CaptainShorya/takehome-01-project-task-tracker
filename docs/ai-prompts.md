# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

## Planning: understanding the brief and writing a specification

Tool: Claude Code (VS Code extension), 2026-12-08.

### Prompt 1: repository analysis and specification

A long structured prompt that asked the AI to act as architect, product analyst and reviewer. It had to read every file in the repo, treat the brief's requirements as binding, separate confirmed facts from inferences and recommendations, propose a small number of differentiators with cost/benefit, and write `docs/spec.md`. It was told explicitly **not** to write any code or modify any other file.

<details>
<summary>Full prompt text (verbatim)</summary>

````markdown
# ROLE: Senior Software Architect, Product Analyst, Technical Lead & Critical Code Reviewer

You are operating inside the root directory of a software application that needs to be developed from scratch.

Your responsibility is to understand the complete project before recommending or planning its implementation.

Act as a combination of:

1. A senior software architect who can design scalable, maintainable systems.
2. A product analyst who can translate project requirements into clear functional specifications.
3. A technical lead who can identify implementation dependencies, risks, and engineering challenges.
4. A critical reviewer who can identify gaps, ambiguities, unnecessary complexity, and opportunities for improvement.
5. A product-minded engineer who can recommend meaningful features that differentiate the application without taking it outside the intended project scope.

**Your primary objective is to thoroughly analyze the repository and develop a comprehensive, implementation-ready specification (`docs/spec.md`).**

Do not start implementing the application yet. First understand the problem, establish the requirements, evaluate the architecture, and create the specification that will guide the subsequent development process.

---

# PHASE 1: COMPLETE REPOSITORY DISCOVERY

Before making recommendations, inspect the entire repository.

The currently visible project structure includes:

```text
project-root/
│
├── docs/
│   ├── ai-prompts.md
│   ├── architecture.md
│   ├── decisions.md
│   ├── plan.md
│   └── schema.md
│
├── .gitignore
├── README.md
└── SUBMISSION.md
```

This is only the visible starting structure. Do not assume that these are the only files present.

## 1.1 Inspect the complete project

Explore:

- All files and directories in the repository.
- All documentation and specification files.
- Existing source code, if any.
- Configuration files.
- Dependency and package management files.
- Database-related files.
- Existing tests and testing configuration.
- Environment variable examples.
- API definitions and integrations.
- Build, deployment, and development configurations.
- Git history and current working-tree status, where available.

Exclude generated files and dependency directories from unnecessary inspection, such as `node_modules`, virtual environments, build output, caches, and large binary assets.

Do not modify existing project files during this discovery process.

## 1.2 Read the existing documentation carefully

Read these files individually and in full:

1. `README.md`
2. `SUBMISSION.md`
3. `docs/architecture.md`
4. `docs/decisions.md`
5. `docs/plan.md`
6. `docs/schema.md`
7. `docs/ai-prompts.md`

For every document, identify:

- Its intended purpose.
- The requirements it establishes.
- Technical constraints it introduces.
- Architectural decisions already made.
- Assumptions that have not been validated.
- Dependencies and implementation expectations.
- Any incomplete or ambiguous sections.
- Information that conflicts with another document.

Do not simply summarize these files. Interpret them collectively and establish what the application is actually expected to accomplish.

**Important:** Treat explicit submission requirements, evaluation criteria, and project constraints as binding. Do not replace them with your own preferred product vision.

## 1.3 Build a repository understanding map

Prepare an internal analysis covering:

- What the application is.
- What problem it solves.
- Who will use it.
- What the expected outcome is.
- Which features are explicitly required.
- Which features are implied.
- What technical limitations exist.
- What has already been decided.
- What remains undecided.

Do not invent requirements when the documentation is silent.

Clearly distinguish:
- Confirmed requirements.
- Reasonable inferences.
- Your recommendations.
- Unresolved questions.

---

# PHASE 2: UNDERSTAND THE CORE PRODUCT LOGIC

Before choosing implementation details, understand the application's actual purpose.

Answer the following questions through repository evidence:

1. What is the central problem this application solves?
2. Why would someone use this application instead of an existing alternative?
3. What is its primary user journey?
4. What are the application's most important operations?
5. What information enters the system?
6. How is that information processed?
7. What information is stored?
8. What output or result does the user receive?
9. What happens in exceptional or unexpected situations?
10. What does a successful end-to-end user experience look like?

## 2.1 Map the core workflows

Identify every major workflow and break it into individual steps.

For each workflow, document:

- Starting point.
- User action.
- Input requirements.
- Validation rules.
- Business logic.
- Backend processing.
- Database interactions.
- External integrations.
- Expected output.
- Failure conditions.
- Recovery behavior.
- Completion criteria.

Represent important workflows using Mermaid flowcharts or sequence diagrams.

For example:

```text
User Action
    ↓
Frontend Validation
    ↓
API Request
    ↓
Backend Processing
    ↓
Business Logic
    ↓
Database / External Service
    ↓
Response
    ↓
User Feedback
```

This is only a conceptual example. Derive the actual architecture from the project requirements.

## 2.2 Identify critical business logic

Identify the logic that makes the application function correctly.

For every critical operation, explain:

- What it does.
- Why it is necessary.
- What data it consumes.
- What transformations or calculations it performs.
- What rules it must follow.
- What could go wrong.
- How correctness will be verified.

Pay particular attention to edge cases and operations that could create inconsistent data.

---

# PHASE 3: REQUIREMENTS ENGINEERING

Convert the findings into a structured requirements system.

## 3.1 Functional requirements

Create a comprehensive list of all required application capabilities.

Assign every requirement a unique identifier:

- FR-001
- FR-002
- FR-003

For each requirement include:

| Field | Description |
|---|---|
| ID | Unique requirement identifier |
| Requirement | What the application must do |
| Rationale | Why it is needed |
| Priority | P0, P1, P2, or P3 |
| Source | Document, submission requirement, code, or inference |
| Dependencies | What must exist first |
| Acceptance criteria | How completion will be verified |
| Edge cases | What exceptional conditions must be handled |

Use these priority definitions:

- P0: Essential for the application to function and satisfy explicit requirements.
- P1: Important functionality that significantly improves the product.
- P2: Valuable enhancements within the project scope.
- P3: Optional improvements that can be deferred.

## 3.2 Non-functional requirements

Evaluate the application for relevant requirements involving:

- Performance.
- Reliability.
- Scalability.
- Security.
- Privacy.
- Maintainability.
- Accessibility.
- Responsiveness.
- Observability.
- Data integrity.
- Error handling.
- Compatibility.
- Deployment.

Do not blindly introduce enterprise-grade requirements. Specify only what makes sense for this application's intended scale and environment.

## 3.3 User roles and permissions

Determine whether the application requires different user roles.

If so, identify:

- Each role.
- Their permissions.
- Their limitations.
- Their interactions with other roles.
- Protected operations.
- Unauthorized access scenarios.

Create a role-permission matrix if applicable.

## 3.4 Edge-case analysis

Think beyond the ideal user journey.

Identify scenarios such as:

- Missing or invalid information.
- Duplicate submissions.
- Network interruptions.
- External service failures.
- Database errors.
- Unauthorized access.
- Concurrent requests.
- Empty states.
- Unexpected user behavior.
- Data inconsistencies.
- Invalid or outdated records.

For every important scenario, recommend how the application should respond.

---

# PHASE 4: ARCHITECTURE AND TECHNICAL DESIGN

Design the architecture only after understanding the requirements.

Do not choose technologies simply because they are popular. Respect existing decisions documented in the repository and recommend changes only when there is a clear technical justification.

## 4.1 Technology stack evaluation

Identify the proposed technology stack.

For each technology, explain:

- Why it is needed.
- What responsibility it will handle.
- Why it is appropriate for this project.
- What alternatives exist.
- Whether the choice introduces additional complexity.

Separate confirmed technology choices from your recommendations.

## 4.2 Application architecture

Define the architecture at the appropriate level of complexity.

Evaluate the need for:

- Frontend application.
- Backend application.
- API layer.
- Business logic layer.
- Data access layer.
- Database.
- Authentication and authorization.
- External services.
- Background processing.
- File or media storage.
- Caching.
- Logging and monitoring.

Do not introduce components without a concrete requirement.

Explain the responsibility of every major component and how they communicate.

Include a Mermaid architecture diagram.

## 4.3 Database design

Analyze `docs/schema.md` and the existing requirements.

Define:

- Required entities.
- Entity attributes.
- Data types.
- Primary keys.
- Foreign keys.
- Relationships.
- Constraints.
- Unique fields.
- Indexing requirements.
- Data validation.
- Referential integrity.
- Data lifecycle and deletion behavior.

Produce:

1. A clear explanation of the data model.
2. An ER diagram using Mermaid.
3. A list of relationships and cardinalities.
4. Important database constraints.
5. Potential database-related risks.

Avoid introducing unnecessary tables or abstract models.

## 4.4 API design

Where the application requires APIs, identify the proposed endpoints.

For each endpoint document:

- HTTP method.
- Route.
- Purpose.
- Authentication requirements.
- Request parameters.
- Request body.
- Response structure.
- Validation rules.
- Relevant status codes.
- Error response format.
- Business logic involved.

Show representative JSON examples where useful.

Do not invent endpoint requirements that are not supported by the project's functionality.

## 4.5 Security architecture

Evaluate relevant security risks:

- Authentication.
- Authorization.
- Input validation.
- Injection attacks.
- Sensitive information exposure.
- Credential management.
- Rate limiting.
- CORS configuration.
- CSRF protection where applicable.
- Secure file handling.
- API abuse.
- Database security.
- Logging of sensitive data.

Recommend practical safeguards proportionate to the project.

---

# PHASE 5: PRODUCT DIFFERENTIATION — MAKE THE APPLICATION STAND OUT

This phase is particularly important.

I do not want to build an application that merely satisfies the minimum requirements if there are meaningful opportunities to make it better.

However, I also do not want unnecessary features, overengineering, or functionality that moves the product away from its original purpose.

Your job is to identify improvements that strengthen the application's central value.

## 5.1 Analyze opportunities

First identify:

- What a basic implementation would look like.
- What functionality competitors or comparable applications commonly provide, if this can be established from available evidence.
- What weaknesses or limitations might exist in a basic implementation.
- What improvements would make this particular application more useful.
- What would make the application memorable during a demonstration or evaluation.

Clearly distinguish verified external findings from your own product hypotheses. Do not invent competitor research.

## 5.2 Propose meaningful differentiators

Explore possible improvements in areas such as:

- Better user experience.
- Workflow automation.
- Intelligent recommendations.
- Context-aware functionality.
- Data visualization.
- Personalization.
- Improved search and filtering.
- Useful analytics.
- Real-time functionality.
- Smart notifications.
- Reduced user effort.
- Better error recovery.
- Accessibility.
- Performance.
- Explainability and transparency.

These are exploration categories, not mandatory features.

Only recommend features relevant to the actual application.

## 5.3 Evaluate every proposed enhancement

Create a feature evaluation matrix:

| Feature | User benefit | Project relevance | Complexity | Risk | Priority |
|---|---|---|---|---|---|

For every recommendation, explain:

1. What the feature does.
2. What problem it solves.
3. Why it is relevant.
4. How it would work technically.
5. What additional components it requires.
6. How it can be tested.
7. Whether it is worth implementing.

Select the three to five strongest differentiators.

Classify all proposals into:

- Core features: Necessary to satisfy the project.
- Recommended improvements: Meaningfully strengthen the product.
- Stretch features: Useful, but only after the core application is stable.
- Out of scope: Interesting ideas that should not be implemented.

**Apply a strict rule:** A feature should only be recommended when its value justifies its implementation cost and complexity.

An impressive application is not necessarily one with the most features. Prioritize depth, usability, reliability, and a polished end-to-end experience.

---

# PHASE 6: UX, TESTING AND QUALITY STRATEGY

## 6.1 User experience

Determine the screens and interfaces needed for the identified workflows.

Where applicable, define:

- Primary screens.
- Navigation structure.
- User interaction patterns.
- Forms.
- Loading states.
- Empty states.
- Success states.
- Error states.
- Confirmation messages.
- Responsive behavior.
- Accessibility considerations.

Avoid designing unnecessary screens.

The UI should make the application's primary workflow easy to understand and complete.

## 6.2 Testing strategy

Develop a testing strategy covering:

- Unit testing.
- Integration testing.
- API testing.
- Database testing.
- End-to-end testing.
- Validation testing.
- Error handling.
- Security testing.
- Regression testing.

Identify what should be tested for every critical requirement.

Provide representative test scenarios using:

| Test ID | Requirement ID | Scenario | Expected result | Priority |
|---|---|---|---|---|

Include happy paths, negative paths, edge cases, and failure scenarios.

## 6.3 Quality and maintainability

Establish project-wide recommendations for:

- Consistent coding conventions.
- Clear module boundaries.
- Reusable components.
- Separation of concerns.
- Configuration management.
- Environment variables.
- Error handling.
- Logging.
- Documentation.
- Test organization.
- Git practices.

Avoid excessive abstractions and premature optimization.

---

# PHASE 7: IMPLEMENTATION ROADMAP

Once the specification is understood, propose a practical development sequence.

Break development into phases:

### Phase A — Project Foundation
Initial setup, dependencies, environment configuration, and project structure.

### Phase B — Core Architecture
Database setup, foundational components, models, services, and API structure.

### Phase C — Core Functionalities
Implement the essential user journeys and business logic.

### Phase D — Product Improvements
Implement the highest-value differentiating features.

### Phase E — Quality Assurance
Testing, validation, security checks, and bug fixes.

### Phase F — Finalization
Documentation, deployment readiness, and submission preparation.

Adapt these phases according to the actual project rather than following them mechanically.

For each phase provide:

- Objectives.
- Files or modules involved.
- Tasks.
- Dependencies.
- Expected deliverables.
- Acceptance criteria.
- Potential risks.

Also include:

1. A recommended implementation order.
2. A dependency map.
3. A list of tasks that can happen independently.
4. A list of tasks that must be completed first.
5. Critical milestones.
6. A definition of done for the complete project.

Prefer vertical development slices that produce testable, working functionality rather than building every frontend component before any backend component.

---

# PHASE 8: DOCUMENTATION DELIVERABLE — docs/spec.md

After completing the analysis, create a comprehensive specification at:

`docs/spec.md`

If this file already exists, inspect it first and preserve useful existing content. Do not overwrite it blindly.

The specification must be detailed enough that another developer or an AI coding agent can use it to implement the application without repeatedly rediscovering the requirements.

Use the following structure:

# Application Specification

## 1. Executive Summary
- Application overview.
- Problem statement.
- Core objective.
- Target users.
- Expected outcome.

## 2. Project Scope
- In-scope functionality.
- Out-of-scope functionality.
- Project constraints.
- Technical limitations.
- Submission requirements.

## 3. Product Understanding
- Core value proposition.
- Primary user journeys.
- Main workflows.
- Success criteria.

## 4. Functional Requirements
- Requirement identifiers.
- Descriptions.
- Priorities.
- Sources.
- Dependencies.
- Acceptance criteria.

## 5. Non-Functional Requirements
- Performance.
- Security.
- Reliability.
- Maintainability.
- Accessibility.
- Privacy.
- Scalability, where relevant.

## 6. User Roles and Permissions
- Roles.
- Capabilities.
- Access restrictions.

## 7. System Architecture
- Architecture overview.
- Technology stack.
- Component responsibilities.
- Module boundaries.
- Communication flows.
- Mermaid diagrams.

## 8. Core Business Logic
- Business rules.
- Processing logic.
- Validations.
- State transitions, where relevant.
- Exception handling.

## 9. Database Design
- Entities.
- Fields.
- Relationships.
- Constraints.
- ER diagram.

## 10. API Specification
- Endpoints.
- Methods.
- Request formats.
- Response formats.
- Error handling.
- Authentication.

## 11. User Interface and Experience
- Screens.
- Navigation.
- User interactions.
- States.
- Responsive behavior.

## 12. Security and Privacy
- Threats.
- Safeguards.
- Data-handling rules.

## 13. Product Differentiation
- Recommended improvements.
- Strongest differentiators.
- Technical implementation approach.
- Scope justification.

## 14. Testing Strategy
- Testing layers.
- Test scenarios.
- Requirement traceability.
- Acceptance criteria.

## 15. Implementation Roadmap
- Phases.
- Tasks.
- Dependencies.
- Milestones.
- Definition of done.

## 16. Risks and Mitigation
- Technical risks.
- Product risks.
- Operational risks.
- Mitigation strategies.

## 17. Assumptions and Open Questions
- Confirmed assumptions.
- Unverified assumptions.
- Missing information.
- Decisions requiring clarification.

## 18. Requirement Traceability Matrix
Connect each major requirement to:
- Its source.
- The relevant architectural component.
- The planned implementation area.
- The corresponding tests.

---

# PHASE 9: CONSISTENCY AND DOCUMENTATION VALIDATION

After generating `docs/spec.md`, check the specification against all existing documentation.

In particular:

- `SUBMISSION.md` must not be contradicted.
- `README.md` must not be silently reinterpreted.
- `architecture.md` must remain consistent with the proposed architecture.
- `decisions.md` must be respected, and unresolved conflicts must be documented.
- `schema.md` must align with the proposed data model.
- `plan.md` must be considered when developing the roadmap.
- `ai-prompts.md` must be understood in the context of the planned AI-assisted workflow.

Do not silently modify existing architectural decisions.

Identify contradictions and recommend resolutions with supporting reasons.

You may create `docs/spec.md` and only that new specification file during this task. Do not modify source code, install packages, run migrations, alter the database, or deploy anything.

Do not update the other documentation files yet. Identify which files will eventually need synchronization after the specification is reviewed and approved.

---

# PHASE 10: FINAL ANALYSIS REPORT

After writing the specification, provide a concise but substantive report in the terminal containing:

### A. Your understanding
Explain what the application does and what problem it solves.

### B. Repository findings
Describe the existing structure, important files, and current state of the project.

### C. Critical requirements
Identify the most important things that must be implemented.

### D. Recommended architecture
Explain the proposed architecture and the reasoning behind it.

### E. Strongest differentiators
Present the three to five best opportunities to improve the product within its scope.

### F. Key technical risks
Identify the main mistakes or engineering challenges to avoid.

### G. Development sequence
Explain what should be built first, what follows, and why.

### H. Open questions
List only genuinely unresolved questions that could materially affect implementation.

### I. Deliverables
Confirm which file was created and which existing files may need synchronization later.

---

# IMPORTANT EXECUTION RULES

1. Do not start coding the application.
2. Do not assume the application's functionality based on its folder names.
3. Thoroughly inspect the repository before making architectural recommendations.
4. Treat explicit project and submission requirements as the primary constraints.
5. Never invent functionality, requirements, APIs, or database entities.
6. Clearly distinguish documented facts from assumptions and recommendations.
7. Avoid unnecessary technologies, dependencies, abstractions, and features.
8. Think critically about whether every suggested feature is worth implementing.
9. Do not compromise essential requirements in favor of flashy differentiators.
10. Make the resulting specification practical, technically detailed, and implementation-ready.
11. Use diagrams and structured tables wherever they improve understanding.
12. If information is unavailable, document the gap instead of guessing.
13. Preserve existing work and do not overwrite useful documentation.
14. Do not make changes outside the specifically authorized specification file.
15. At the end, verify that `docs/spec.md` is readable, internally consistent, and grounded in the repository.

## THE STANDARD YOU MUST MEET

I should be able to hand `docs/spec.md` to another capable developer or AI coding agent and have them understand:

- Exactly what needs to be built.
- Why it needs to be built.
- Who it is being built for.
- How the application is expected to work.
- What the architecture should look like.
- How its major components communicate.
- What the database should contain.
- What rules the business logic must enforce.
- How errors and edge cases should be handled.
- What makes the application better than a basic implementation.
- How to implement, test, validate, and complete the project.

**Begin with repository discovery. Do not implement the application. Your primary deliverable is a high-quality `docs/spec.md` based on a thorough understanding of the actual project.**
````

</details>

### What I got

`docs/spec.md`: functional requirements tagged by source (brief / inferred / recommended / open question), the task state machine, a PostgreSQL schema, the API, a test plan, a six-session roadmap and a list of open questions. It also pointed out that the folder wasn't a git repository yet, and that deleting tasks conflicts with the "history can't be deleted" rule. It proposed soft delete to resolve that.

### What I corrected

The spec recommended **TypeScript**. I only know JavaScript, and the brief says to use the stack you're fastest in and warns against submitting code you can't explain. See Prompt 2.

### Prompt 2: changing the language

> For the tech stack, can I use JavaScript in place of TypeScript. Or guide me how to understand TypeScript as I only know JavaScript right now, and after this implement the next step.

### What I got

Agreement to switch to JavaScript, with an explanation of what TypeScript would have given and how to keep most of that value: Zod runtime validation, the shared state-machine module, JSDoc. It also dropped the Drizzle ORM for plain SQL with `pg`, because Drizzle's main benefit is TypeScript types. It then updated `docs/spec.md` §7.1 and initialised the git repository.

### What I corrected

I agreed with the switch and didn't change the decision. I checked that the spec no longer mentioned TypeScript: file paths were changed from `.ts` to `.js`, and the database section now says `pg` with plain SQL instead of Drizzle.

### Prompt 3: publishing

> Do this work for me as well 1 and 2

It logged Prompt 1 above verbatim, created the public GitHub repository through my browser (I was already signed in), and pushed the first commits.

## Session 1: foundation (project structure, database, sign-in)

Tool: Claude Code, 2026-12-08.

### Prompt 4

> Before deployment, start with the session 1 task and after the completion of the task tell me about it

### What I got

The npm workspaces (`shared`, `server`, `client`), the full schema as a SQL migration with a small migration runner, sign-in with server-side sessions (bcrypt, httpOnly cookie, login rate limit, CSRF guard), a seed script for demo users, a React login page and navigation shell, and 23 automated tests against a real PostgreSQL test database. It checked the installed library versions before writing code against them (Mantine 9, React Router 8, Vite 8, Vitest 5, Zod 4 were newer than it knew). It also deliberately disabled the CSRF guard once, to prove the tests catch it.

### What went wrong, and what we did

1. **The login page crashed on the first keystroke.** The AI-written input handler read `event.currentTarget.value` *inside* the `setValues(v => …)` updater. React runs that updater later, when `currentTarget` is already `null`, so the page went blank with `Cannot read properties of null (reading 'value')`. The build and all 23 server tests passed: only signing in through a real browser exposed it. The fix reads the value first: `const { value } = event.currentTarget;` then calls `setValues`. **Lesson:** passing server tests don't prove the UI works, so I click through every session's work in the browser.
2. **The database migration failed:** Windows Application Control blocked the `citext` and `pg_trgm` extension DLLs. Rather than weaken a Windows security setting, the schema was changed to need no extensions (see `decisions.md`, Decision 3, which is my reversed decision).

### Prompts 5–6: database access

> I don't know the password, walk me through resetting it

> Done all these steps for me and ask me for password

I didn't know my local `postgres` password. Instead of resetting it and pasting a password into the chat, the AI proposed (and I chose) creating a dedicated `tasktracker` database login with a generated password written straight into the git-ignored `server/.env`. It ran a script as Administrator (one UAC prompt) that relaxed localhost authentication for about 10 seconds, created the login and databases, and restored the original `pg_hba.conf`. It then checked that a password-less login was refused again.

## Session 2: projects, membership, tasks (2026-12-09)

Tool: Claude Code.

### Prompt 7

> Yes, start building (after asking for a brief of the tasks first)

### What I got

The visibility rule (one shared function), the projects and membership API, tasks with `KEY-n` references, the history timeline and comments, three new pages (Projects, Project detail, Task detail), and 31 new tests (54 in total). Before writing code it re-read the spec sections for this session and the existing schema, so the new code used the tables and error codes already in place.

### What went wrong, and what we did

1. **A test the AI wrote asserted the wrong thing.** It expected a new project to have 2 members, but the response is built before the extra member is added, so it has 1. The code was right and the test was wrong, so the test was fixed.
2. **All the new tests passed first time, which I didn't trust.** So the AI broke the visibility rule on purpose: exactly the 3 visibility tests failed. Then it restored the rule. **Lesson:** a test that has never failed proves little.
3. **I couldn't find the Delete button.** The code was fine, but I was looking at the project page. Delete lives on the task page, reached by clicking a task title. This is a small usability gap: someone new could miss it.
4. **I declined the AI's browser testing** to save my usage limit. Instead the AI gave me a step-by-step checklist and I did the manual checks myself on the live site. Everything passed.


## Session 3: lifecycle, blockers, assignment (2026-12-09)

Tool: Claude Code.

### Prompt 8

> Start Session 3

### What I got

The state machine in `shared/` (with a unit test for every status pair), `POST /tasks/:id/transitions` with row locks and the blocker check, `allowedTransitions` in the task data, add/remove blockers with a cycle check, assign/unassign, and three UI pieces on the task page (status buttons, assignee picker, blocker picker). 45 new tests, 99 in total. The AI first read the spec sections for this session and the existing task code.

### What went wrong, and what we did

1. **Nothing failed on the first run, which again I did not take as proof.** The tests include the hard cases: two people moving the same task at once (one wins, one is refused), and a three-task loop.
2. **The pickers have limits.** The blocker picker offers the first 100 tasks of the project, so a project with more would need a search call. Fine for now, noted for later.
3. **The AI only built the client and did not open it.** I ran the AI's manual checklist on the live site myself, and every step worked as required. No fixes were needed after deploy.

## Session 4: finding things, bulk actions, CSV (2026-12-09)

Tool: Claude Code.

### Prompt 9

> Start Session 4

### What I got

A single query builder for search, filters, sorting and paging; the bulk endpoint that reuses the single-task functions; the CSV export; the Tasks and My tasks pages with the filter bar, bulk bar and results dialog; and 16 new tests (115 in total). The AI first read its notes from earlier sessions and only the spec sections for this session.

### What went wrong, and what we did

1. **Two of my new tests failed on the first run, and it was the test data, not the app.** The test helper set a task to Done without a finished-time, and the database refused it (the rule from Decision 5: Done needs a `completed_at`). The first fix set the two columns in two separate statements, which failed the same way, because the database checks the whole row at each statement. The second fix sets both in one statement. It is a good sign that the database rule caught a wrong test setup.
2. **The overdue tests use dates far in the past and future** (2000 and 2999), so they don't depend on today's date. A fixed clock for tests arrives with the dashboard in session 5.
3. **The AI did not open the pages.** It only built the client. The manual checklist is the check, as in earlier sessions.

### Prompt 10

> Start Session 5, provide me manual checklist to look finally, do not automatically test it until I told you to do so, I need to save token for doing further implementation on the project

### What I got

The clock additions, the dashboard and alerts services and routes, the new list filters, the Dashboard and Alerts pages with the nav badge, a rich seed script, and 19 new tests (134 in total). The AI read the saved notes and only the spec sections for this session, did not open a browser, and ended with a manual checklist.

### What went wrong, and what we did

1. **One new test failed on the first run, and the test was wrong, not the app.** The expected list of chart counts had two weeks in the wrong order. The app's output was correct, so the expectation was fixed. (The week-by-week array is easy to misread because the oldest week comes first.)
2. **A new router could have changed an existing answer.** The first version of the dashboard routes asked for sign-in for every path that reached it, so an unknown `/api/...` URL would have given 401 instead of 404. The check was moved onto each route.
3. **The seed was first wrong about blockers in the archived project** (it would have made finished tasks wait on unfinished ones, and blocker events could be dated before the task was created). The archived project now has none, and a blocker is dated after both tasks exist.
4. **The seed was tried only on the test database,** twice, to check that the second run changes nothing. It has not been run on the live database yet: that happens when you push, because Render runs it on start.
5. **The phone-width check found a cut-off column.** The browser window could not be made narrow, so the live site was shown inside a 390 px wide frame instead. The Overdue column in "Who has what" was clipped (minimum table width 320 px against 306 px available). Lowered to 260 px, redeployed, and checked again.

## Session 6: harden and submit (2026-12-09)

Tool: Claude Code.

### Prompt 11

> Start session 6.

### What I got

The AI read its saved notes, the spec's security and testing sections and the route list, then wrote one security test file (15 tests, 149 in total), replaced the blocker picker's "first 100 tasks" list with a server search, filled in `SUBMISSION.md`, added the pointer in `README.md`, and updated the docs.

### What went wrong with prompt 11, and what we did

1. **The new tests passed first time, which proves little by itself.** One assertion (`dash.body.tiles ?? ... ?? dash.body` is truthy) could never fail, so it was removed. The other checks compare status codes and then re-read the database, so they would fail if a route stopped checking access.
2. **The first draft of the submission notes said two service files were "long".** One of them (`listing.js`) is 146 lines. The text was corrected to name only `tasks.js` (about 400 lines).
3. **The AI did not open the pages.** The manual checklist is the check, as in earlier sessions.

### Prompt 12

> What is still partial, fix this then tell me

### What I got

A new `GET /api/users/people` endpoint, the Assignee filter now lists people, and members can bulk-assign colleagues. 2 more tests (151 in total).

### What went wrong, and what we did

- **The first version of the people query left out a member who is on no project** (the test caught it: an empty list). It now always includes the person asking.
