# EKODI-LIVE-RELAY-CLOUD-001: 방송할 때만 켜지는 에코디 중계장치.
FROM node:22-alpine
RUN apk add --no-cache ffmpeg ca-certificates
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund --ignore-scripts
COPY relay.mjs server.mjs ./
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
