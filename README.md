# School SaaS Platform

A multi-tenant, modular School Management & Communication SaaS platform built as a TypeScript monorepo. It provides a NestJS + Prisma backend API, a Next.js admin & staff web portal, and a React Native (Expo) app for students and parents, with real-time messaging and classroom channels powered by Socket.IO.

---

## Monorepo Structure

```text
school-saas/
├── apps/
│   ├── api/          # NestJS 11 REST API, Socket.IO gateway, Prisma ORM (PostgreSQL)
│   ├── admin-web/    # Next.js 15 + Tailwind CSS web dashboard (RTL Arabic / English)
│   └── app/          # Expo / React Native mobile & web app (students & parents)
├── packages/
│   └── shared/       # Shared enums, roles, and module catalog metadata
├── package.json
├── pnpm-workspace.yaml
└── start-all.bat     # Windows helper script to check PostgreSQL and start API, Admin Web, and Expo Web
```

---

## Tech Stack

- **Monorepo & Package Manager:** `pnpm` workspaces, TypeScript
- **Backend (`@school-saas/api`):** NestJS 11, Prisma 6, PostgreSQL, JWT (`passport-jwt`), Socket.IO, `class-validator`
- **Admin Web (`@school-saas/admin-web`):** Next.js 15, React 19, Tailwind CSS, Lucide Icons, `socket.io-client`
- **Mobile / User App (`@school-saas/app`):** Expo 58, React Native 0.88, `expo-blur`, `socket.io-client`

---

## Key Features & Modules

### Multi-Tenant Core
- **School Isolation:** Tenant-scoped data per `schoolId` and short school codes.
- **Role-Based Access Control:** `SCHOOL_ADMIN`, `VICE_PRINCIPAL`, `SUPERVISOR`, `TEACHER`, `PARENT`, and `STUDENT`.
- **Academic Structure:** Academic years, grades, classrooms, subjects, timetables, student/parent linking, and CSV bulk student import.

### Modular SaaS Capabilities
- **Groups (`GROUPS`):** Telegram-style broadcast channels for classrooms and activities, pinned announcements banner, post comment controls, nested reply quotes, and real-time updates.
- **Direct Communication (`COMMUNICATION`):** 1-on-1 real-time messaging over WebSockets, reply quotes, message editing/deletion, and teacher work-hour auto-replies.
- **Attendance & Behavior (`ATTENDANCE`):** Daily attendance tracking and student behavior notes.
- **Homework & Grades (`HOMEWORK`):** Assignments, submissions, timetables, and grading.
- **Transport (`TRANSPORT`):** School bus management and boarding/drop-off alerts.
- **Finance (`FINANCE`):** Fee invoices, installments, and payment reminders.

---

## Prerequisites

- **Node.js** (v20+ recommended)
- **pnpm**
- **PostgreSQL** (local PostgreSQL running on port `5432`)

---

## Getting Started

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment Variables

Copy the example environment files and adjust values for your local database and secrets:

```bash
# Backend API
cp apps/api/.env.example apps/api/.env

# Admin Web
cp apps/admin-web/.env.example apps/admin-web/.env.local
```

**`apps/api/.env`**
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/school_saas?schema=public"
JWT_SECRET="change-me-in-production"
JWT_EXPIRES_IN="7d"
PORT=3001
```

**`apps/admin-web/.env.local`**
```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

### 3. Initialize the Database

Make sure PostgreSQL is running and the `school_saas` database exists, then generate the Prisma client, apply migrations, and optionally seed sample data:

```bash
pnpm db:generate
pnpm db:migrate:deploy
pnpm --filter @school-saas/api prisma:seed
```

When changing `apps/api/prisma/schema.prisma` during development, create a migration file with:

```bash
pnpm db:migrate:dev
```

### 4. Run the Applications

Run each app in separate terminals:

```bash
# Backend API (http://localhost:3001/api)
pnpm dev:api

# Admin Web Dashboard (http://localhost:3000)
pnpm dev:admin

# User Mobile / Expo App
pnpm dev:app
```

On Windows, you can also launch all services at once using:

```bat
start-all.bat
```

---

## Workspace Scripts

| Command | Description |
| --- | --- |
| `pnpm dev:api` | Start the NestJS API in watch mode (`:3001`) |
| `pnpm dev:admin` | Start the Next.js Admin Web dashboard (`:3000`) |
| `pnpm dev:app` | Start the Expo development server |
| `pnpm --filter @school-saas/app web` | Run the Expo app in web mode |
| `pnpm db:generate` | Generate Prisma Client |
| `pnpm db:migrate:dev` | Create and apply a new Prisma migration in development |
| `pnpm db:migrate:deploy` | Apply pending Prisma migrations (team/production sync) |
| `pnpm db:push` | Quick schema prototype push (no migration file) |
| `pnpm typecheck` | Typecheck `@school-saas/api`, `@school-saas/admin-web`, and `@school-saas/app` |
| `pnpm --filter @school-saas/api prisma:seed` | Seed the database via `apps/api/prisma/seed.ts` |
| `pnpm --filter @school-saas/app typecheck` | Run TypeScript type checking on the mobile app |
