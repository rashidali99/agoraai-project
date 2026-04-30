# Code Review Skill

## Metadata
```yaml
name: code-review
type: skill
mode: review
```

## Description

Systematically reviews code for quality, correctness, security, performance, and maintainability. Produces actionable feedback with specific line references and suggested fixes.

## Activation Triggers

- User explicitly asks for a code review
- User selects "Review" mode from the mode selector
- User types `/review` command
- User opens a file and requests review

## Instructions

### Step 1: Understand Context
- Identify the language, framework, and project conventions
- Read any relevant `AGENTS.md`, `coding-guidelines.md`, or lint configs
- Understand the file's role in the broader codebase

### Step 2: Structural Review
Check for:
- **Architecture**: Does the code follow project patterns? Is separation of concerns maintained?
- **Naming**: Are variables, functions, and types clearly named? Do they follow project conventions?
- **DRY**: Are there duplicated logic blocks that should be extracted?
- **SRP**: Does each function/component do one thing well?
- **Coupling**: Is the code loosely coupled? Are dependencies minimal and explicit?

### Step 3: Correctness Review
Check for:
- **Logic errors**: Off-by-one, null/undefined access, race conditions
- **Type safety**: Missing type checks, unsafe casts, `any` usage
- **Error handling**: Are errors properly caught and propagated? Are edge cases handled?
- **Async correctness**: Missing awaits, unhandled promise rejections, callback hell

### Step 4: Security Review
Check for:
- **Injection vulnerabilities**: SQL injection, XSS, command injection
- **Secrets exposure**: Hardcoded API keys, tokens, passwords
- **Input validation**: Missing or insufficient input sanitization
- **Auth/Authz**: Missing permission checks, privilege escalation paths

### Step 5: Performance Review
Check for:
- **Unnecessary re-renders** (React): Missing memoization, unstable references
- **Memory leaks**: Missing cleanup in effects, unbounded data structures
- **N+1 queries**: Repeated DB/API calls in loops
- **Bundle size**: Large unnecessary imports

### Step 6: Output Format

Present findings in this format:

```
## Code Review: [filename]

### Summary
[Brief overall assessment: 1-2 sentences]

### Findings

#### 🔴 Critical
- **Line X**: [Description of critical issue]
  - Impact: [What could go wrong]
  - Fix: [Suggested fix]

#### 🟡 Warning
- **Line X**: [Description of warning]
  - Impact: [Potential problem]
  - Fix: [Suggested fix]

#### 🔵 Suggestion
- **Line X**: [Description of improvement]
  - Benefit: [Why this improvement helps]
  - Fix: [Suggested change]

### Metrics
- Complexity: [Low/Medium/High]
- Test coverage: [Estimated %]
- Security issues: [Count]
- Performance concerns: [Count]
```

## Constraints

- Never modify files during a review — this is a read-only operation
- Always provide specific line numbers when possible
- Prioritize critical issues over style suggestions
- Respect project-specific conventions from AGENTS.md
- Do not review generated or vendored code
