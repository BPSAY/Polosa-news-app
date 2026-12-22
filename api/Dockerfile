# --- build stage ---
FROM golang:1.27 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -o /out/polosa-api ./cmd/polosa-api

# --- runtime stage ---
FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=build /out/polosa-api /app/polosa-api
COPY feeds.json /app/feeds.json
COPY seed /app/seed
ENV DB_PATH=/data/polosa.db \
    ENGINE_URL=http://engine:8090 \
    FEEDS_PATH=/app/feeds.json \
    SEED_DIR=/app/seed \
    LISTEN=:8080
VOLUME /data
EXPOSE 8080
CMD ["/app/polosa-api"]
