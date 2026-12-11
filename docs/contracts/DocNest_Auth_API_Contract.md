# DocNest — Auth API Contract

## Scope and authentication

DocNest uses **MongoDB-backed sessions**, not Supabase Auth. Passwords are hashed with bcrypt. The server issues an HttpOnly session cookie after signup/login. Browser clients must send credentials (`credentials: "include"`). Derive the current user exclusively from the verified session cookie; never trust a client-supplied user id.

Protect mutations with an appropriate CSRF/origin strategy (trusted frontend origin). Do not log or return plaintext passwords.

## Session cookie

| Property | Value |
| --- | --- |
| Name | `docnest_session` |
| HttpOnly | `true` |
| Secure | `true` in production; `false` in local development |
| SameSite | `lax` |
| Path | `/` |
| Max-Age | 14 days (`SESSION_MAX_AGE_MS`) |

Cookie value is a signed opaque token (`token.signature`). On login/signup, prior sessions for that user are invalidated (session rotation). On logout, the session row is deleted and the cookie is cleared. Expired sessions are rejected and removed.

`SESSION_SECRET` must be at least 32 characters and must never be exposed to the browser or committed to the repository.

## User object

```json
{
  "id": "507f1f77bcf86cd799439011",
  "name": "Ada Lovelace",
  "email": "ada@example.com"
}
```

| Field | Contract |
| --- | --- |
| id | MongoDB ObjectId string |
| name | Display name (trimmed, 1–120 characters) |
| email | Normalized unique email |

Never return `passwordHash` or internal session tokens in API responses.

## Endpoint summary

| Method | Endpoint | Auth | Rate limit | Purpose |
| --- | --- | --- | --- | --- |
| POST | /api/auth/signup | No | Yes (40 / 15 min) | Create account and session |
| POST | /api/auth/login | No | Yes (40 / 15 min) | Authenticate and create session |
| GET | /api/auth/me | Cookie | No | Current user |
| POST | /api/auth/logout | Cookie optional | No | Destroy session |

Rate limiting applies only to signup and login. Session restore via `/auth/me` is not rate-limited so normal navigation does not lock users out.

## 1. Sign up

```http
POST /api/auth/signup
Content-Type: application/json
```

### Request body

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "correct-horse-battery",
  "confirmPassword": "correct-horse-battery"
}
```

| Field | Rules |
| --- | --- |
| name | Required, trimmed, 1–120 characters |
| email | Required, valid email; stored normalized (lowercase) |
| password | Required, 8–128 characters |
| confirmPassword | Must equal `password` |

### Response: 201 Created

```http
Set-Cookie: docnest_session=...; Path=/; HttpOnly; SameSite=Lax; Max-Age=1209600
```

```json
{
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Ada Lovelace",
    "email": "ada@example.com"
  }
}
```

Duplicate email → `409` with a clear account-exists message. Validation failures → `400`.

## 2. Sign in

```http
POST /api/auth/login
Content-Type: application/json
```

### Request body

```json
{
  "email": "ada@example.com",
  "password": "correct-horse-battery"
}
```

### Response: 200 OK

Same `Set-Cookie` and `{ "user": ... }` shape as signup.

Invalid credentials → `401` with a **generic** message (`Invalid email or password`). Do not reveal whether the email exists.

## 3. Current user

```http
GET /api/auth/me
```

### Response: 200 OK

```json
{
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "name": "Ada Lovelace",
    "email": "ada@example.com"
  }
}
```

### Response: 401 Unauthorized

```json
{
  "error": "Unauthorized"
}
```

Missing, invalid, or expired cookie → 401. Used by the app shell to restore login after refresh.

## 4. Logout

```http
POST /api/auth/logout
```

### Response: 204 No Content

Clears `docnest_session` and deletes the matching session document when present. Idempotent when already logged out.

## Shared error response

Auth endpoints may return either a string error or a structured body (validation):

```json
{
  "error": "Validation failed",
  "details": {}
}
```

or

```json
{
  "error": "Invalid email or password"
}
```

| HTTP status | Typical cases |
| --- | --- |
| 400 | Validation failed |
| 401 | Unauthorized / invalid credentials |
| 409 | Email already registered |
| 429 | Too many signup/login attempts |
| 500 | Internal error |

## Frontend expectations

- Signup: name, email, password, confirm password; inline validation and loading/error states.
- Sign-in: email and password.
- After signup/login, treat the session cookie as the source of truth; call `GET /api/auth/me` on protected layout load.
- Redirect unauthenticated users to sign-in; redirect authenticated users away from auth pages.
- No social login or password-reset flow in this contract.
