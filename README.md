# Bank-Sponsored Inventory System — Backend API

Multi-tenant inventory, procurement, sales, stock ledger, and reporting Web API built with **ASP.NET Core 10**, **Entity Framework Core**, and **SQL Server**.

## Key Architecture & Features
- **Multi-Tenant Isolation:** Every business tenant (`BusinessTenant`) is isolated via the authenticated JWT `tenant_id` claim.
- **Ledger-Based Stock Management:** Product on-hand balances are computed from immutable `StockMovement` ledger entries (`Purchase`, `Sale`, `Adjustment`, `Transfer`) with serializable transactions.
- **Role-Based Authorization:** `Admin` and `Staff` roles with password hashing via `IPasswordHasher<AppUser>`.
- **Full Audit Trail:** All state-changing operations write tenant-scoped `AuditEntry` records queryable via `/api/reports/audit-trail`.
- **Production Hardening:** Built-in rate limiting (`FixedWindow` global + login policy), configurable CORS (`AllowedOrigins`), ProblemDetails error handling, and database readiness health check.

## Prerequisites
- .NET 10 SDK
- SQL Server LocalDB (Windows) or SQL Server

## Configuration & Secrets
`appsettings.json` does not store a production JWT signing key. For local development, `appsettings.Development.json` (git-ignored; see `appsettings.Development.json.example`) or .NET User Secrets provides `Jwt:Key`:

```powershell
cd InventorySystem.Backend
dotnet user-secrets set "Jwt:Key" "<BASE64_ENCODED_32_BYTE_KEY>"
```

## Database Setup & First Admin Bootstrap
From `InventorySystem.Backend`:

```powershell
dotnet tool install --global dotnet-ef
dotnet ef database update
dotnet run -- --bootstrap-admin
```

`--bootstrap-admin` initializes an empty database with your first `BusinessTenant` and `Admin` account (requiring at least a 12-character password).

## Run the API
From `InventorySystem.Backend`:

```powershell
dotnet restore
dotnet run
```

- **Health & DB Readiness:** `http://localhost:5080/api/health`
- **Swagger UI (Development):** `http://localhost:5080/swagger`
- **OpenAPI JSON (Development):** `http://localhost:5080/openapi/v1.json`

## API Endpoints Overview
- **Auth (`/api/auth`):** `POST login` (supports optional `tenantId` / `businessName` disambiguation), `POST change-password`, `GET me`, `GET admin-check`
- **Users (`/api/users`, Admin):** `GET /`, `GET {id}`, `POST staff`, `PATCH {id}/role`, `PATCH {id}/activate`, `PATCH {id}/deactivate`, `POST {id}/reset-password`
- **Products (`/api/products`):** `GET /`, `GET {id}`, `POST /` (Admin), `PUT {id}` (Admin), `PATCH {id}/activate` (Admin), `PATCH {id}/deactivate` (Admin)
- **Warehouses (`/api/warehouses`):** `GET /`, `GET {id}`, `POST /` (Admin), `PUT {id}` (Admin), `PATCH {id}/activate` (Admin), `PATCH {id}/deactivate` (Admin)
- **Purchases (`/api/purchases`):** `GET /`, `GET {id}`, `POST /` (Admin), `PUT {id}` (Admin, draft), `POST {id}/cancel` (Admin, draft), `POST {id}/receive` (Admin)
- **Sales (`/api/sales`):** `GET /`, `GET {id}`, `POST /` (Admin), `PUT {id}` (Admin, draft), `POST {id}/cancel` (Admin, draft), `POST {id}/complete` (Admin), `POST {id}/payments` (Admin), `GET {id}/payments`
- **Stock (`/api/stock-balances`, `/api/stock-movements`, `/api/stock-adjustments`, `/api/stock-transfers`):** Balances, movement history, Admin stock adjustments, and Admin inter-warehouse stock transfers
- **Dashboard & Reports (`/api/dashboard/summary`, `/api/reports/*`):** `stock-balance`, `stock-movements`, `purchases`, `sales`, `audit-trail`

## Run Automated Tests
From the repository root:

```powershell
dotnet test
```

## Run the Frontend
From `InventorySystem.Frontend`:

```powershell
npm install
npm run dev
```

Open `http://localhost:5173` and sign in with the bootstrapped Admin account.

## Frontend End-to-End Tests
Install the Chromium test browser once:

```powershell
cd InventorySystem.Frontend
npm run test:e2e:install
```

Run the unauthenticated smoke test:

```powershell
npm run test:e2e
```

Authenticated tests use environment variables and do not store credentials in source:

```powershell
$env:E2E_EMAIL = "elias@gmail.com"
$env:E2E_BUSINESS = "Elias Plc"
$env:E2E_PASSWORD = "<your-admin-password>"
npm run test:e2e
```
