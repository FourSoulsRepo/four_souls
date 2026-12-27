# Four Souls server

Notes for the dedicated server of [Four Souls](https://github.com/FourSoulsRepo/four_souls): for people who run one, and for developers. The game's own pages are in the [game wiki](https://github.com/FourSoulsRepo/four_souls/blob/main/docs/wiki/Home.md).

## Server admins

* [Dedicated server on a VPS](Dedicated-server-on-a-VPS) — rent a server and host games for friends.
* [Server as a systemd service](Server-as-a-systemd-service) — the server binary, started by systemd.
* [Server in Docker](Server-in-Docker) — the release image from GHCR, or one Dockerfile builds it.
* [Server with Docker Compose and Caddy](Server-with-Docker-Compose-and-Caddy) — HTTPS on your domain.
* [Server from a local build](Server-from-a-local-build) — your own binary in the Docker setup.
* [Load test](Load-test) — play whole games against your server and see how much it takes.

## Developers

* [Server](Server) — how the lobby, game rooms and transport fit together.
* [Bots](Bots) — bot levels, their worlds, card values, server options, a new set's rule, and the arena that measures them.
