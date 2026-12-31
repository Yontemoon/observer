# api

Receives events from my projects. Runs on port 3001 in dev:

```sh
cp apps/api/.env.example apps/api/.env   # then fill in DATABASE_URL
pnpm --filter api dev
```

## Ingest keys

Each service sends events with its own key. This creates one, along with the
project and service if they don't exist yet, in the database `DATABASE_URL`
points to:

```sh
pnpm --filter api key:create filmcc web --kind site --env development
```

`--kind` defaults to `api` and `--env` to `production`. The key is shown once,
because only its hash is stored. To revoke a key, set its `revoked_at`.

## Routes

The `/v1` routes need an `Authorization: Bearer <ingest key>` header.

- `GET /health`: 200 if the API can reach the database, otherwise 503.
- `GET /v1/whoami`: the project and service that the key belongs to.
- `POST /v1/events`: saves a JSON array of 1 to 100 events, up to 1 MB. Projects
  use the [SDK](../../packages/sdk) for this. The rules for an event are in
  [packages/contract](../../packages/contract).

```sh
curl http://localhost:3001/v1/events \
  -H "Authorization: Bearer $OBSERVER_KEY" \
  -d '[{
    "event_id": "0b0e7c1e-3f0a-4a53-9d53-0c4d3c1f2a10",
    "type": "deploy.finished",
    "level": "info",
    "message": "Deployed main",
    "occurred_at": "2026-12-31T19:00:00Z",
    "data": { "commit": "1cce3dc" }
  }]'
```

`level` is `debug`, `info` (the default), `warn`, `error` or `fatal`. `message`
and `data` are optional. `event_id` is a UUID that the sender creates and
reuses when it retries, so a retry is never saved twice.

| Status | Meaning                                                               |
| ------ | --------------------------------------------------------------------- |
| 202    | Accepted. `{ "received": 2, "saved": 1 }` means one was a duplicate.  |
| 400    | Not JSON, or an event is invalid. `issues` says which. Nothing saved. |
| 401    | The key is missing, unknown or revoked.                               |
| 413    | Over 100 events or 1 MB.                                              |
