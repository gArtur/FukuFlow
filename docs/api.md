# API reference

Authenticated portfolio routes require an `Authorization: Bearer <token>` header. `GET /api/health` reports server health.

## Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/auth/status` | Check setup and auth status |
| POST | `/api/auth/setup` | Initial password setup |
| POST | `/api/auth/login` | Login and receive JWT token |
| POST | `/api/auth/logout` | End the client session |
| POST | `/api/auth/change-password` | Change password |

## Persons
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/persons` | List all persons |
| POST | `/api/persons` | Add a new person |
| PUT | `/api/persons/:id` | Update a person |
| DELETE | `/api/persons/:id` | Delete a person |
| PUT | `/api/persons/reorder` | Reorder persons |

## Assets
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/assets` | List all assets with history |
| POST | `/api/assets` | Add an asset with an optional initial valuation |
| PUT | `/api/assets/:id` | Update an asset |
| DELETE | `/api/assets/:id` | Delete an asset |

Asset creation accepts an optional `initialValuation` payload with the first Snapshot date, value, Investment Change or opening capital, and funding classification. The asset and first valuation are saved atomically. Assets can also be created without a Snapshot.

## Snapshots
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/assets/:id/snapshot` | Add a value snapshot |
| POST | `/api/assets/:id/snapshot/bulk` | Import snapshots atomically |
| PUT | `/api/snapshots/:id` | Update a snapshot |
| DELETE | `/api/snapshots/:id` | Delete a snapshot |

## Transfers

| Method | Endpoint | Description |
|--------|----------|-------------|
| PUT | `/api/transfers/:id` | Create or update a linked transfer between two assets |
| DELETE | `/api/transfers/:id` | Delete a linked transfer |

The transfer ID is a caller-generated UUID. The request includes source and destination asset IDs, departure and arrival dates, transfer amount, post-transfer valuations and optional notes.

Snapshot and bulk-import payloads support `flowKind`, `openingCapital` and `requestId`; bulk imports may also preserve linked transfer metadata.

## Categories
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/categories` | List all categories |
| POST | `/api/categories` | Add a new category |
| PUT | `/api/categories/:id` | Update a category |
| DELETE | `/api/categories/:id` | Delete a category |

## Settings & Backup
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/settings` | Get app settings |
| POST | `/api/settings` | Update app settings |
| GET | `/api/backup` | Export portfolio data and settings |
| POST | `/api/backup/restore` | Replace portfolio data from a backup |
