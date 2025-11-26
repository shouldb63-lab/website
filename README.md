# Simple Product Search App

### What is included
- backend/: Node.js + Express + SQLite backend
- frontend/: Single-page frontend (HTML + JS)
- Dockerfile & docker-compose.yml for easy deployment

### Quick start (local)
1. Install Node.js >= 18
2. Copy `.env.example` to `backend/.env` and set ADMIN_PASS
3. From `backend/` run:
   ```
   npm install
   npm start
   ```
4. Open http://localhost:3000

### Admin
- Use the admin password (ENV var) and the admin UI available on the main page (open "لوحة الإدارة").
- Admin endpoints require header `x-admin-pass` or query `admin_pass`.

### Persistence & backups
- The app stores data in `backend/data.db`. Make regular copies of that file to keep backups.
- Docker-compose mounts `backend/uploads` and `backend/data.db` so that files persist outside the container.

### Notes
- This is a minimal workable app for quick deployment. You can extend it (user auth, nicer UI, cloud DB) as needed.


# Admin login
Use POST /api/admin/login with JSON { password } to receive a token. Store token in localStorage as 'admin_token' and use Authorization: Bearer <token> for admin endpoints.
