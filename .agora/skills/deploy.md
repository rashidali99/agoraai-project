# Deploy Skill

## Metadata
```yaml
name: deploy
type: skill
mode: build
```

## Description

Handles application deployment to various cloud providers and environments. Manages build, configuration, environment variables, and deployment pipeline.

## Activation Triggers

- User asks to deploy the application
- User types `/deploy` command
- User specifies a target environment (staging, production)

## Instructions

### Step 1: Assess Project

- Identify the project type (web app, API, desktop, serverless)
- Read deployment-related config files:
  - `Dockerfile`, `docker-compose.yml`
  - `vercel.json`, `netlify.toml`
  - `fly.toml`, `railway.json`
  - `package.json` scripts
  - `Cargo.toml` (for Tauri/Rust projects)
- Check for environment variable requirements (`.env.example`)
- Verify the project builds successfully

### Step 2: Validate Build

Before deploying:
1. Run the build command: `npm run build` or equivalent
2. Verify no TypeScript errors: `tsc --noEmit`
3. Run linter: `npm run lint`
4. Run tests: `npm test`
5. Check for uncommitted changes: `git status`

If any step fails, report the issue and stop.

### Step 3: Select Target

Ask the user (or infer from config) which deployment target:

| Target | Use Case |
|--------|----------|
| Vercel | Next.js, React SPA |
| Netlify | Static sites, JAMstack |
| Fly.io | Docker-based, full-stack |
| Railway | Node.js, databases |
| AWS | Enterprise, custom infra |
| Docker | Self-hosted, portable |
| Tauri | Desktop app bundles |

### Step 4: Configure

Based on the target:
- **Vercel**: Ensure `vercel.json` or auto-detection works. Set environment variables.
- **Fly.io**: Create/update `fly.toml`. Set secrets via `fly secrets set`.
- **Docker**: Build image, tag, and push to registry.
- **Tauri**: Build platform-specific bundles.

Set environment variables:
```bash
# Example for Fly.io
fly secrets set DATABASE_URL=... \
  JWT_SECRET=... \
  NODE_ENV=production
```

### Step 5: Deploy

Execute the deployment:

```bash
# Vercel
vercel --prod

# Fly.io
fly deploy

# Docker
docker build -t app:latest .
docker push registry/app:latest

# Tauri
cargo tauri build
```

### Step 6: Verify Deployment

After deploying:
1. Check the deployment URL responds with 200
2. Verify health endpoints return healthy
3. Check error logs for issues
4. Confirm environment variables are set correctly

### Step 7: Report

```
## Deployment Report

### Target
- Platform: [Vercel/Fly.io/Docker/etc.]
- Environment: [staging/production]
- URL: [deployment URL]

### Build
- Duration: [Xs]
- Size: [X MB]
- Warnings: [count]

### Status
- ✅ Build succeeded
- ✅ Tests passed
- ✅ Deployed successfully
- ✅ Health check passed

### Next Steps
- [Any post-deployment actions needed]
```

## Constraints

- Never deploy without user confirmation
- Never expose secrets in logs or deployment output
- Always build and test before deploying
- Never deploy to production from an unclean git state
- Respect `.env` files — never include `.env` in deployment
- For Tauri desktop apps, build on the target platform
