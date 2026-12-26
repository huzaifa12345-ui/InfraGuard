# InfraGuard — Authentication & Role-Based Access Control (RBAC)

## 1. Authentication Flow & Role Permissions Diagram

```mermaid
flowchart TD
    REQ["Incoming HTTP Request\nAuthorization: Bearer <token>"]
    PUB{"Public Route?"}
    VERIFY["Verify Signature & Expiration\n(itsdangerous URLSafeTimedSerializer)"]
    USER_CHK["Load User from DB\nCheck account_status == 'active'\nCheck token_version matches"]
    ROLE_CHK{"Role Authorized\nfor Endpoint?"}
    OWN_CHK{"Resource Ownership /\nAssignment Valid?"}
    ALLOW["Execute Handler\n(200 / 201)"]
    E401["401 Unauthorized"]
    E403["403 Forbidden"]

    REQ --> PUB
    PUB -- Yes --> ALLOW
    PUB -- No --> VERIFY
    VERIFY -- Invalid/Expired --> E401
    VERIFY -- Valid --> USER_CHK
    USER_CHK -- Inactive or Revoked --> E401
    USER_CHK -- Active --> ROLE_CHK
    ROLE_CHK -- No --> E403
    ROLE_CHK -- Yes --> OWN_CHK
    OWN_CHK -- No --> E403
    OWN_CHK -- Yes --> ALLOW
```

## 2. Token Architecture

- **Signing**: Tokens are cryptographically signed with `SECRET_KEY` using `itsdangerous.URLSafeTimedSerializer` (`backend/app/utils/security.py`).
- **Expiration**: Default `AUTH_TOKEN_MAX_AGE_SECONDS = 86400` (24 hours).
- **Immediate Revocation**: Every user row stores an integer `token_version`. Logging out, changing passwords, or deactivating a user increments `token_version`, immediately invalidating all previously issued tokens without needing a separate token blacklist table.
- **Password Hashing**: Passwords are hashed using Werkzeug's salted `scrypt` / PBKDF2 implementation (`generate_password_hash` / `check_password_hash`). Plaintext passwords are never stored, logged, or returned.

## 3. Account Provisioning Rules

1. **Citizens**: Self-register via `POST /api/v1/auth/register`. The backend ignores any client-supplied role field and always assigns `role = "citizen"`.
2. **Workers**: Created exclusively by authenticated Admins via `POST /api/v1/workers/`. There is no public worker registration endpoint.
3. **Administrators**: Provisioned via the secure CLI command:
   ```powershell
   cd backend
   .\venv\Scripts\flask.exe --app run.py create-admin
   ```
   There is no public admin registration route.

## 4. Role Permission Matrix

| Capability | Citizen | Worker | Admin |
| --- | --- | --- | --- |
| Public tracking & contact form | Yes | Yes | Yes |
| Submit road/drainage complaints | Yes | No | No |
| View own complaints & private photos | Yes | No | Yes (all) |
| View assigned tasks & submit repair evidence | No | Yes (assigned only) | Yes (all) |
| Approve / reject complaints | No | No | Yes |
| Create / deactivate workers & assign tasks | No | No | Yes |
| Verify repairs & mark `Resolved` | No | **Strictly Blocked (403)** | Yes |
| View analytics, duplicate alerts & export CSV/PDF | Own PDF only | No | Yes |
