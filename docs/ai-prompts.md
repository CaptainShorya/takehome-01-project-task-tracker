# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

## Planning: understanding the brief and writing a specification

Tool: Claude Code (VS Code extension), 2026-12-08.

### Prompt 1: repository analysis and specification

A long structured prompt that asked the AI to act as architect, product analyst and reviewer. It had to read every file in the repo, treat the brief's requirements as binding, separate confirmed facts from inferences and recommendations, propose a small number of differentiators with cost/benefit, and write `docs/spec.md`. It was told explicitly **not** to write any code or modify any other file.

<!-- TODO: paste the full prompt text here verbatim -->

### What I got

`docs/spec.md`: functional requirements tagged by source (brief / inferred / recommended / open question), the task state machine, a PostgreSQL schema, the API, a test plan, a six-session roadmap and a list of open questions. It also pointed out that the folder wasn't a git repository yet, and that deleting tasks conflicts with the "history can't be deleted" rule. It proposed soft delete to resolve that.

### What I corrected

The spec recommended **TypeScript**. I only know JavaScript, and the brief says to use the stack you're fastest in and warns against submitting code you can't explain. See Prompt 2.

### Prompt 2: changing the language

> For the tech stack, can I use JavaScript in place of TypeScript. Or guide me how to understand TypeScript as I only know JavaScript right now, and after this implement the next step.

### What I got

Agreement to switch to JavaScript, with an explanation of what TypeScript would have given and how to keep most of that value: Zod runtime validation, the shared state-machine module, JSDoc. It also dropped the Drizzle ORM for plain SQL with `pg`, because Drizzle's main benefit is TypeScript types. It then updated `docs/spec.md` §7.1 and initialised the git repository.

### What I corrected

<!-- Fill in if you changed anything after reviewing. -->
