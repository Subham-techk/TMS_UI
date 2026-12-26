# TMS ERP – Backend API contract

The Angular UI keeps **no business data in the browser**. It reads everything from this API after sign-in and sends every change back to it. Build the endpoints below and the UI works without any further change.

- **Base URL:** set in `src/app/core/config/api.config.ts` (`API_BASE_URL`, currently `https://localhost:7001/api`).
- **Format:** JSON, camelCase property names, exactly as in the TypeScript interfaces in `src/app/core/erp/erp.models.ts`. Dates are strings `YYYY-MM-DD`; date-times are `YYYY-MM-DDTHH:mm`. Amounts are numbers.
- **CORS:** allow the UI's origin (for local work `http://localhost:4200`), methods `GET, POST, PUT, DELETE`, headers `Authorization, Content-Type`.
- **Company scope:** every user belongs to one company. Every endpoint except login and register must return and change only the data of the signed-in user's company (take the company from the token, never from the request).

## 1. Authentication

| Method | Path | Body | Success response |
|---|---|---|---|
| POST | `/auth/register` | `{ company, admin }` | `200` `{ token, user }` |
| POST | `/auth/login` | `{ email, password }` | `200` `{ token, user }` |
| GET | `/auth/me` | – | `200` `user` |

`user`:

```json
{ "id": "U1", "fullName": "Asha Rao", "email": "owner@newco.example", "role": "Admin", "linkedDriverId": "" }
```

- `role` must be one of `Admin`, `Dispatcher`, `Accountant`, `Driver`. The menu and screens open by role.
- `linkedDriverId` is only for the `Driver` role: the `id` of that person's record in `/drivers`.
- `title` and `avatarInitials` are optional; the UI fills them if they are missing.

`POST /auth/register` body:

```json
{
  "company": { "name": "NewCo Roadlines", "legalName": "NewCo Roadlines Pvt Ltd", "gstin": "27AAMCM4821K1Z5", "pan": "AAMCM4821K", "...": "all CompanyProfile fields" },
  "admin": { "name": "Asha Rao", "email": "owner@newco.example", "phone": "9800000001", "password": "secret123" }
}
```

The server must: create the company, create the admin user (role `Admin`), create one branch (Head Office, from the company address) and return `{ token, user }` so the admin is signed in directly. Return `409` with a message when the email is already registered.

**Token.** The UI sends `Authorization: Bearer <token>` on every other call. On `401` it signs the user out and opens the login page. The token is the only thing the UI keeps (in `sessionStorage`, so a page refresh does not sign the user out).

**Passwords** must be stored hashed on the server (for example BCrypt/Argon2), never as plain text.

## 2. Company profile and alerts

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/company` | – | `CompanyProfile` |
| PUT | `/company` | `CompanyProfile` | `CompanyProfile` |
| GET | `/alerts/read` | – | `string[]` – ids of alerts this user has marked read |
| PUT | `/alerts/read` | `string[]` (the full list) | `string[]` |

## 3. Data resources

All 21 resources have the same four endpoints:

| Method | Path | Meaning | Response |
|---|---|---|---|
| GET | `/{resource}` | all records of the company | `200` array |
| POST | `/{resource}` | create; the body is the full record **including `id`** | `200`/`201` |
| PUT | `/{resource}/{id}` | replace the record with the body | `200` |
| DELETE | `/{resource}/{id}` | delete | `200`/`204` |

| Resource path | Screen | Interface in `erp.models.ts` |
|---|---|---|
| `/customers` | Masters › Customers | `Customer` (with `contacts[]`, `sites[]`, `documents[]`) |
| `/vendors` | Masters › Vendors & Transporters | `Vendor` |
| `/vehicles` | Masters › Vehicles | `Vehicle` |
| `/drivers` | Masters › Drivers | `Driver` |
| `/routes` | Masters › Routes | `RouteMaster` |
| `/materials` | Masters › Materials | `Material` |
| `/rate-contracts` | Masters › Rate Contracts | `RateContract` |
| `/branches` | Administration › Branches | `Branch` |
| `/users` | Administration › Users & Roles | `ErpUser` |
| `/quotations` | Booking › Quotations | `Quotation` |
| `/bookings` | Booking › Bookings | `Booking` |
| `/lorry-receipts` | Booking › LR / Bilty, Dispatch › POD | `LorryReceipt` (with `items[]`, `pod`) |
| `/trips` | Dispatch › Trips, Tracking | `Trip` (with `advances[]`, `expenses[]`, `events[]`) |
| `/fuel-logs` | Fleet › Fuel | `FuelLog` |
| `/maintenance-jobs` | Fleet › Maintenance | `MaintenanceJob` |
| `/tyres` | Fleet › Tyres | `Tyre` |
| `/invoices` | Accounts › Freight Invoices | `FreightInvoice` (with `lines[]`) |
| `/receipts` | Accounts › Receipts | `Receipt` (with `allocations[]`) |
| `/vendor-payments` | Accounts › Transporter Payments | `VendorPayment` |
| `/settlements` | Accounts › Driver Settlements | `Settlement` |
| `/vouchers` | Accounts › Vouchers | `Voucher` |

The path of each resource can be changed in one place: `RESOURCE` in `api.config.ts`.

### Rules the server must follow

1. **Ids come from the UI.** `id` is a string such as `CUS-my4ahx4mti130`, created in the browser and sent in the `POST` body. Store it as the primary key (together with the company). Do not replace it; other records refer to it (`customerId`, `tripId`, `lrIds`, `billId` …).
2. **Store the whole record and return it unchanged in `GET`.** Nested arrays and objects (`contacts`, `items`, `pod`, `advances`, `expenses`, `events`, `lines`, `allocations`) are part of the parent record: save them with it and return them with it. They can be child tables or a JSON column.
3. **`PUT` replaces the full record**, including its nested arrays.
4. **Document numbers come from the UI** (`lrNo`, `tripNo`, `invoiceNo`, `bookingNo`, `receiptNo` …, format `PREFIX/26-27/0001`). Put a unique index on them per company and return `409` when a number already exists; the UI then shows the message and reads the data again.
5. **One screen action can send several calls**, one after the other, in this order: all `POST`s, then `PUT`s, then `DELETE`s. Example – creating a trip sends `POST /trips`, then `PUT /vehicles/{id}`, `PUT /drivers/{id}` and `PUT /lorry-receipts/{id}` (status and trip link). The status changes are worked out in the UI; the server only has to save what it receives.
6. **Errors:** return a suitable status (`400` validation, `401` no/expired token, `403` not allowed, `404` not found, `409` duplicate) with a body `{ "message": "text for the user" }`. The UI shows `message` as it is.
7. **Roles:** if a role may not read a resource, return `403` on its `GET`; the UI treats that list as empty for that user. Suggested access: `Admin` everything; `Dispatcher` masters, booking, dispatch, fleet; `Accountant` customers, vendors, billing and accounts, reports; `Driver` own trips, fuel.

### What the UI calls, and when

- **After sign-in / page refresh:** `GET /auth/me` (refresh only), then in parallel `GET /company`, `GET /alerts/read` and `GET` on all 21 resources (23 calls). Screens open only after all of them have answered.
- **While working:** only the writes described above. Lists are not fetched again on every screen; they are fetched again only after a failed write or a new sign-in.
- **Reports and dashboard** are calculated in the UI from the loaded data. There are no report endpoints.

## 4. Known limits of this contract

- All records of a company are loaded at sign-in (no paging). This is fine for a few thousand LRs; for larger volumes add date filters/paging to the list endpoints and the UI lists.
- Calls of one action are separate requests, not one database transaction. If one in the middle fails, the earlier ones stay saved; the UI then reloads to show the real state.
- Document numbers are issued by the UI, so two users saving at the same moment can get the same number; rule 4 (unique index + `409`) protects the data.
- `/users` saves the user list only (no password field). To let those users sign in, the server has to set a password for them, for example by emailing a set-password link.
- File uploads (POD copy, customer documents) send only the file name, not the file. A file upload endpoint is not part of this contract yet.
