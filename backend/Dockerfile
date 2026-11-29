FROM golang:1.25-alpine AS builder
WORKDIR /app
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -mod=vendor -o /bolohisaab-server ./cmd/server

FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=builder /bolohisaab-server /app/bolohisaab-server
COPY --from=builder /app/migrations /app/migrations
EXPOSE 8080
CMD ["/app/bolohisaab-server"]
