# Refactor Skill

## Metadata
```yaml
name: refactor
type: skill
mode: build
```

## Description

Analyzes code structure and applies refactoring improvements while preserving behavior. Focuses on readability, maintainability, performance, and adherence to project conventions.

## Activation Triggers

- User explicitly asks for a refactor
- User types `/refactor` command
- User selects code and asks to "clean up" or "improve"

## Instructions

### Step 1: Analyze Current State
- Read the target file(s) completely
- Identify the public API / exported interface — this must be preserved
- Note any tests that exist for the target code
- Check `AGENTS.md` and `coding-guidelines.md` for project conventions

### Step 2: Identify Refactoring Opportunities

Look for these common patterns:

#### Extract Function
- Long functions (>30 lines) that do multiple things
- Duplicated code blocks
- Complex conditional logic that deserves a named function

#### Simplify
- Unnecessary nested conditionals → early returns
- Complex boolean expressions → named variables
- Redundant type assertions
- Over-engineered abstractions

#### Rename
- Unclear variable/function names
- Inconsistent naming conventions
- Names that don't match the domain language

#### Reorganize
- Related functions scattered across files
- Mixed levels of abstraction
- Unclear file boundaries

#### Modernize
- Outdated patterns that have modern alternatives
- Missing type safety improvements
- Unused imports/variables

### Step 3: Plan the Refactor

Before making changes:
1. List each refactoring step in order
2. Identify which steps are independent vs. sequential
3. Ensure each step is small and reversible
4. Note any risk areas (complex logic, edge cases)

Present the plan:
```
## Refactor Plan: [filename]

### Steps
1. [Step 1 description] — Risk: Low/Medium/High
2. [Step 2 description] — Risk: Low/Medium/High
...

### Preserved
- [What stays the same: exports, behavior, etc.]

### Changed
- [What will be different: structure, naming, etc.]
```

### Step 4: Execute

- Apply changes one step at a time
- After each step, verify the file still compiles/types correctly
- Use the project's diff format to show changes
- If a step introduces errors, revert and reassess

### Step 5: Verify

- Run type checking: `tsc --noEmit`
- Run linting: `eslint [files]`
- Run tests if available: `npm test`
- Review the final diff to ensure no unintended changes

## Constraints

- Never change the public API / exported interface without explicit user approval
- Preserve all existing behavior — refactoring must be behavior-preserving
- One refactoring technique per change — don't mix renames with logic changes
- Always show the diff and get approval before applying
- If tests exist, ensure they still pass after refactoring
- Do not refactor generated code, vendored code, or lock files
