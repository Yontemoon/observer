# worker

Checks whether my sites are up and alerts me on Discord when one goes down. It
is always running and has no routes.

```sh
cp apps/worker/.env.example apps/worker/.env   # then fill in DATABASE_URL
pnpm --filter worker dev
```

It works on whatever database `DATABASE_URL` points to, and that includes
deleting old rows. Without `DISCORD_WEBHOOK_URL` it does everything except send
alerts.

## Jobs

| Job           | Runs                    | What it does                                                    |
| ------------- | ----------------------- | --------------------------------------------------------------- |
| `check-sites` | Every minute            | Pings sites, opens and resolves incidents, sends pending alerts |
| `clean-up`    | On start and then daily | Deletes pings older than 30 days and events older than 90 days  |

To run one by hand:

```sh
pnpm --filter worker job check-sites
```

## What gets checked

Every service with a `url`, unless its project is archived. A site is up if it
answers with a 2xx status within 10 seconds, after following redirects.

Three failures in a row open an incident, and two successes in a row resolve
it. Each incident sends one alert when it opens and one when it resolves. If
Discord can't be reached, the alert is sent again with the next check.

## Deploying to Railway

- Apply the migrations in `packages/db` first.
- Start it with `node apps/worker/dist/index.js` rather than through pnpm, so that it receives the shutdown signal.
- Set `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` to 30. The default is 0, which stops the old copy in the middle of a check.
