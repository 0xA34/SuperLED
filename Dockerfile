FROM node:22-bookworm-slim AS web
WORKDIR /ui
COPY web/package.json web/package-lock.json ./
RUN npm ci --ignore-scripts
COPY web/ ./
RUN npm run build

FROM golang:1.24-bookworm AS build
WORKDIR /src
COPY server/ .
COPY --from=web /ui/dist/ ./ui_dist/
RUN CGO_ENABLED=0 go build -buildvcs=false -mod=vendor -trimpath -ldflags="-s -w" -o /out/led-server .

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates curl tzdata && rm -rf /var/lib/apt/lists/* && useradd --system --uid 10001 --create-home led && mkdir -p /data && chown led:led /data
COPY --from=build /out/led-server /usr/local/bin/led-server
USER led
ENV MEDIA_DIR=/data LISTEN=:8879
EXPOSE 8879
ENTRYPOINT ["led-server"]
