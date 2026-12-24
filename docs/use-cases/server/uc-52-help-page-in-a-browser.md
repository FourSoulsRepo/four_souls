# UC-52: Open a server's address in a browser

**Module:** `pkg/server`, `pkg/server/cmd/server`
**Status:** Implemented
**Actors:** Player
**Goal:** A player who opens the server in a browser learns how to join
**Preconditions:** A dedicated server runs; maybe behind Caddy

## Main scenario (happy path)

1. The player types the server's address in a browser.
2. The server answers `/` with a help page.
3. The page shows the server's name and version.
4. It links to the releases page to download the game.
5. It lists the steps: start the app, **Play**, **Online**.
6. It shows the address to type in **Server address**.

## Alternative scenarios and errors

* **1a. Behind Caddy:** `https://<domain>/` shows the page.
  * `http://<domain>/` is sent on to HTTPS by Caddy.
  * The address on the page is the bare domain.
* **1b. A plain server, port 80:** only with `-web_port 80`.
  * That port serves the page and nothing else.
  * Off by default (owner, 2026-12-04).
* **1c. A plain server, game port:** `http://<ip>:4774/` shows the page.
* **2a. Language:** by the browser's `Accept-Language`.
  * English or Russian; English for any other language.
* **2b. Another path:** `/x` answers 404.
* **2c. A game hosted from the app:** no page; `/` answers 404.
* **6a. A game port other than 4774:** the address carries it, e.g. `1.2.3.4:5000`.

## Postconditions

* The player knows where to get the game and what to type.
