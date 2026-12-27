# Four Souls dedicated server from the latest GitHub release (8.19).
#
# The release also publishes this image, ready to run (35.19):
#   docker run ... ghcr.io/foursoulsrepo/four-souls-server:0.3.2
#
# This file builds no source code. Put it and build.sh in an empty
# folder, then:
#
#   ./build.sh                     # image four-souls-server:0.3.2
#   docker run -d --name four-souls --restart unless-stopped \
#     --stop-timeout 15 --memory 1g --cpus 1 \
#     -p 4774:4774 -v four-souls-data:/data four-souls-server:0.3.2
#
# Update: run ./build.sh again. It passes the newest version, so Docker
# downloads only when a new release is out; then replace the container
# (wiki page "Server in Docker"). Without VERSION, a cached download is
# kept: add --no-cache to fetch the latest again.
#
# A fixed release instead of the latest: ./build.sh 0.3.1
# The release workflow (server-image.yml) replaces the download stage
# with the release's own unpacked archive (--build-context download=…),
# so its image holds the very binary of the archive.
# The image shows its version in its label and in the server's first
# log line ("app 0.3.2").
# Settings: FOUR_SOULS_* ENV variables, e.g. -e FOUR_SOULS_NAME=Basement
# (wiki page "Dedicated server on a VPS", Options).

ARG ALPINE=3.24.2

FROM alpine:${ALPINE} AS download
ARG VERSION=latest
# Set by BuildKit: amd64 or arm64. The legacy builder leaves it empty,
# so the CPU is read from uname then.
ARG TARGETARCH
RUN set -eu; \
    arch=${TARGETARCH:-$(uname -m)}; \
    case "$arch" in \
      amd64|x86_64) arch=amd64 ;; \
      arm64|aarch64) arch=arm64 ;; \
      *) echo "unsupported CPU: $arch" >&2; exit 1 ;; \
    esac; \
    name="four-souls-server-linux-$arch"; \
    url="https://github.com/FourSoulsRepo/four_souls/releases/latest/download/$name.tar.gz"; \
    if [ "$VERSION" != latest ]; then \
      url="https://github.com/FourSoulsRepo/four_souls/releases/download/v${VERSION#v}/$name.tar.gz"; \
    fi; \
    wget -q -O /tmp/server.tar.gz "$url"; \
    tar -xzf /tmp/server.tar.gz -C /tmp; \
    install -m 755 "/tmp/$name/four_souls_server" /four_souls_server; \
    install -m 644 "/tmp/$name/LICENSE" "/tmp/$name/NOTICE" /

FROM alpine:${ALPINE}
ARG VERSION=latest
LABEL org.opencontainers.image.title="Four Souls server" \
    org.opencontainers.image.version="${VERSION}" \
    org.opencontainers.image.source="https://github.com/FourSoulsRepo/four_souls" \
    org.opencontainers.image.licenses="MIT"
RUN addgroup -S four-souls \
    && adduser -S -D -H -G four-souls -h /data four-souls \
    && mkdir -p /data \
    && chown four-souls:four-souls /data
COPY --from=download /four_souls_server /usr/local/bin/four_souls_server
# The server's licenses (GR-87), e.g.
#   docker run --rm --entrypoint cat <image> /usr/share/doc/four-souls-server/NOTICE
COPY --from=download /LICENSE /NOTICE /usr/share/doc/four-souls-server/
ENV FOUR_SOULS_PORT=4774 \
    FOUR_SOULS_RECORDS=/data/records \
    FOUR_SOULS_SAVES=/data/saves
# Memory, sized for a container of 1 CPU and 1 GB (34.18, EV-67).
# Go does not read the container's memory limit; GOMEMLIMIT tells it.
# Set it to about 75% of the limit (docker run -m): 768MiB for 1g,
# 1536MiB for 2g. The rest covers short peaks and the files the kernel
# caches for the container.
# GOGC=400 runs the GC a quarter as often as the default 100 (35.9).
# A hard bot makes about 0.85 GB of garbage a second while it thinks
# (GR-40); its live part stays small, so GOGC sets how often GC runs.
# 35.9 (20 standard and 3 hard tables, 1 CPU, 1 GB, 5 min a run):
#   GOGC 200: GC 8% of the CPU, peak RSS 61-62 MB;
#   GOGC 400: GC 4%, peak 92-105 MB;
#   GOGC 800: GC 2%, peak 154-319 MB; responses were the same.
# The heap may grow to five times its live part, so GOGC decides up to
# about 150 MB live (rooms take 0.13 to 0.55 MB each, 35.12; -max_games
# is 100); above that, GOMEMLIMIT does.
# GOMAXPROCS stays Go's own choice: 2 under --cpus 1 (Go never picks
# fewer than 2 for a CPU limit). The quota then throttles the process
# (55 of 300 s; GC pauses up to 32 ms), yet responses were better than
# with GOMAXPROCS=1: median 0.6 ms against 5 to 10 ms, p99 8-18 ms
# against 14-19 ms. With one P a thinking hard bot keeps the run queue
# full, and Go checks the network only every 10 ms (Load-test, 35.9).
ENV GOMEMLIMIT=768MiB \
    GOGC=400
WORKDIR /data
VOLUME /data
EXPOSE 4774
USER four-souls
# /healthz answers 200 while the server's lobby answers.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${FOUR_SOULS_PORT}/healthz" || exit 1
# SIGTERM (docker stop) closes every game cleanly, within 10 seconds;
# docker run --stop-timeout 15 gives it that time before a kill.
STOPSIGNAL SIGTERM
ENTRYPOINT ["four_souls_server"]
