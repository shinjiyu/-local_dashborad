FROM node:20-alpine
WORKDIR /app
COPY protocols.mjs registry-loader.mjs server.mjs ./
COPY static ./static
COPY registry.example.json ./registry.json
ENV PORT=9780
EXPOSE 9780
CMD ["node", "server.mjs"]
