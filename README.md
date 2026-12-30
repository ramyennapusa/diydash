# Draft2Done Web App

A React single-page application for managing DIY and home improvement projects. Plan tasks, upload photos, track supplies, save reference links, and invite collaborators — all in one place.

Live at **[draft2done.co](https://draft2done.co)**

## Features

### Authentication
- Sign-up with email + password, email verification via 6-digit code
- Sign-in, forgot password, change password, delete account
- No-login demo mode with two sample projects

### Projects
- Create projects with a cover photo, title, description, and status (Planning / In Progress / Completed)
- AI-generated task suggestions powered by **Amazon Bedrock + Claude**
- Dashboard with project stats
- Search, status filter, and sort

### 4-tab project view

| Tab | What it does |
|---|---|
| **Tasks** | Add, complete, reorder, assign, and delete tasks; multi-select delete |
| **Pictures** | Upload and view project photos; AI shopping suggestions from photos |
| **Supplies** | Shopping list — track supplies with quantity, size, link, purchase status; multi-select delete |
| **References** | Save links by source type (website, Instagram, Pinterest, YouTube, TikTok, etc.); multi-select delete |

### Collaboration
- Invite by email with Full access or View only permission
- Accept or decline incoming collaboration requests
- Leave a project (non-owner)
- Invite link redemption flow (`/invite?token=...`)

## Tech Stack

| Layer | Technology |
|---|---|
| UI framework | React 19 |
| Routing | React Router 7 |
| Build tool | Vite 7 |
| Authentication | AWS Amplify + Amazon Cognito |
| Media storage | Amazon S3 (via Cognito Identity Pool credentials) |
| Backend API | AWS Lambda (Node.js 20.x) + Amazon API Gateway |
| Database | Amazon DynamoDB |
| AI | Amazon Bedrock — Claude Haiku 4.5 |
| Product search | SerpAPI (Google Shopping) |
| Email | Amazon SES |
| Hosting | Amazon S3 + CloudFront at `draft2done.co` |

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Install dependencies

```bash
cd draft2done-webapp
npm install
```

### Environment variables

Create a `.env.local` file (or run `deploy.sh` from the infra repo to generate `.env.production` automatically):

```
VITE_API_BASE_URL=https://<api-gateway-id>.execute-api.us-west-2.amazonaws.com/prod
VITE_COGNITO_USER_POOL_ID=us-west-2_XXXXXXXXX
VITE_COGNITO_CLIENT_ID=<client-id>
VITE_COGNITO_IDENTITY_POOL_ID=us-west-2:XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
VITE_REGION=us-west-2
VITE_S3_MEDIA_BUCKET=prod-draft2done-media
```

### Development

```bash
npm run dev
# App available at http://localhost:3000
```

### Production build

```bash
npm run build   # output in dist/
npm run preview # preview locally
```

### Other scripts

```bash
npm run lint    # ESLint
npm test        # Jest + React Testing Library
```

## Deployment

The webapp is deployed automatically by the infra repo's `deploy.sh`:

```bash
cd draft2done-infra
./deploy.sh --webapp
```

This reads Terraform outputs, writes `.env.production`, runs `npm run build`, syncs `dist/` to S3, and invalidates the CloudFront cache.

## Project Structure

```
draft2done-webapp/
├── src/
│   ├── components/          # All React components
│   │   ├── Login.jsx        # Auth flow (sign-up, sign-in, forgot password)
│   │   ├── ProjectsList.jsx # Projects list with search and filter
│   │   ├── ProjectDetails.jsx  # 4-tab project view
│   │   ├── ProjectTasks.jsx
│   │   ├── ProjectPictures.jsx
│   │   ├── ProjectVideos.jsx    (exists but not integrated into the current UI)
│   │   ├── ProjectMaterials.jsx
│   │   ├── ProjectReferences.jsx
│   │   ├── CreateProject.jsx
│   │   ├── Dashboard.jsx
│   │   ├── Account.jsx
│   │   ├── InviteLanding.jsx
│   │   ├── DemoLanding.jsx
│   │   └── ...
│   ├── services/
│   │   ├── api.js           # REST API client (JWT auth headers)
│   │   ├── auth.js          # Cognito auth helpers
│   │   └── s3Media.js       # S3 media access via Identity Pool
│   ├── config/
│   │   └── auth.js          # Cognito configuration
│   ├── App.jsx              # React Router routes and auth state
│   └── main.jsx             # App entry point; Amplify configuration
├── public/
├── vite.config.js
└── package.json
```

## Routes

| Route | Component | Auth required |
|---|---|---|
| `/` | `Login.jsx` (unauthenticated) / `ProjectsList.jsx` (authenticated) | No |
| `/dashboard` | `Dashboard.jsx` | Yes |
| `/project/:id` | `ProjectDetails.jsx` | Yes |
| `/account` | `Account.jsx` | Yes |
| `/invite` | `InviteLanding.jsx` | No (redirects to `/` immediately if no token or not signed in) |
| `/demo` | `DemoLanding.jsx` | No |
| `/demo/birthday` | Demo project (read-only) | No |
| `/demo/patio` | Demo project (read-only) | No |
| `/privacy` | `PrivacyPolicy.jsx` | No |
| `/support` | `Support.jsx` | No |
