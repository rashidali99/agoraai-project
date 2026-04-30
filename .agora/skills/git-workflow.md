# Git Workflow Skill

## Metadata
```yaml
name: git-workflow
type: skill
mode: build
```

## Description

Manages git operations including branching, commits, pull requests, and merge workflows. Follows project-specific git conventions and produces clean, meaningful commit history.

## Activation Triggers

- User asks to commit, push, or create a PR
- User types `/git` command
- User asks about git status, diff, or history

## Instructions

### Step 1: Assess Current State

```bash
git status           # Current changes
git branch           # Current branch
git log --oneline -5 # Recent history
git diff --stat      # Change summary
```

Understand:
- What branch are we on?
- Are there uncommitted changes?
- What's the recent commit history style?

### Step 2: Branch Strategy

Follow the project's branching convention. Default:

| Branch | Purpose |
|--------|---------|
| `main` | Production-ready code |
| `develop` | Integration branch |
| `feature/*` | New features |
| `fix/*` | Bug fixes |
| `refactor/*` | Code refactoring |
| `chore/*` | Maintenance tasks |

Creating a branch:
```bash
git checkout main
git pull origin main
git checkout -b feature/add-user-auth
```

### Step 3: Staging Changes

Stage files thoughtfully:
- **Related changes** should be in the same commit
- **Unrelated changes** should be separate commits
- **Generated files** (dist/, build/) should not be committed
- **Secrets** must never be committed

```bash
# Stage specific files
git add src/middleware/auth.ts src/routes/auth.ts

# Review what's staged
git diff --cached
```

### Step 4: Writing Commit Messages

Follow Conventional Commits format:

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `refactor`: Code refactoring (no feature/fix)
- `docs`: Documentation changes
- `style`: Formatting, no code change
- `test`: Adding/updating tests
- `chore`: Build, tooling, dependencies
- `perf`: Performance improvement

Examples:
```
feat(auth): add JWT authentication middleware

Implement JWT-based auth with bcrypt password hashing.
Includes /register and /login endpoints.

Closes #42
```

```
fix(api): handle null user in auth middleware

Previously, a null user object would cause a 500 error.
Now returns 401 with proper error message.
```

### Step 5: Push and PR

Push the branch:
```bash
git push origin feature/add-user-auth
```

Create a pull request with:

**Title**: Same format as commit message summary
**Description**:
```markdown
## Summary
[Brief description of what this PR does]

## Changes
- [Change 1]
- [Change 2]
- [Change 3]

## Testing
- [How to test]
- [Test cases covered]

## Screenshots (if applicable)
[Before/After screenshots]
```

### Step 6: Merge Strategy

- **Squash merge** for feature branches with messy history
- **Merge commit** for long-lived branches
- **Rebase** for clean linear history on feature branches

### Step 7: Common Operations

#### Undo last commit (keep changes)
```bash
git reset --soft HEAD~1
```

#### Amend last commit
```bash
git add [forgotten files]
git commit --amend --no-edit
```

#### Resolve merge conflicts
```bash
git merge main
# Resolve conflicts in editor
git add [resolved files]
git commit
```

#### Interactive rebase (clean up history)
```bash
git rebase -i HEAD~3
# squash, reword, reorder commits
```

## Constraints

- Never force-push to `main` or `develop`
- Never commit secrets, API keys, or credentials
- Never commit generated files (dist/, build/, node_modules/)
- Always pull before pushing to avoid conflicts
- Write meaningful commit messages — no "wip" or "fix stuff"
- Keep PRs focused — one concern per PR
- Request review for non-trivial changes
