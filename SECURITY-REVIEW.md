# Security review

The findings below were identified during the frontend/backend review. The listed code changes have been applied; the line references point to the current implementation unless noted otherwise.

| # | Severity | File | Lines | Finding and remediation |
|---|----------|------|-------|-------------------------|
| 1 | 🔴 CRITICAL | `anguissa-staff-api/src/main/java/com/anguissago/staffapi/controller/AuthController.java` | 98-115 | Public registration previously trusted requested roles, allowing privilege escalation. Role assignment is now restricted to authenticated administrators, and only a super-administrator can assign `ROLE_SUPER_ADMIN`. |
| 2 | 🟠 HIGH | `anguissa-staff-api/src/main/java/com/anguissago/staffapi/controller/ClientController.java` | 843-853 | `/sync-login` previously accepted unauthenticated synchronization requests. It now requires the `X-Mikrotik-Sync-Secret` header and returns an error if the server secret is missing or invalid. Configure `MIKROTIK_SYNC_SECRET` and send the matching header from the RouterOS integration before enabling this endpoint. |
| 3 | 🟠 HIGH | `anguissa-staff-api/src/main/java/com/anguissago/staffapi/models/UserEntity.java` | 65-67 | User serialization could expose the BCrypt password hash. `getPassword()` is now ignored by JSON serialization. |
| 4 | 🟡 MEDIUM | `anguissa-staff-webui/src/app/login/login.component.ts` | 57-58 (removed) | Login response/profile data, including the JWT-bearing profile, was written to the browser console. Those log statements have been removed. |

## Verification

- Backend: `mvn -B test` — 8 tests passed.
- Frontend: `npm test -- --watch=false --browsers=ChromeHeadless` — 12 tests passed.
- Frontend production build: `npm run build` — succeeded. Angular reported the existing CommonJS optimization warning for Leaflet.
- `git diff --check` — passed.

This report documents application-code findings only. Deployment configuration, local environment files, and containerization were not changed as part of this review.
