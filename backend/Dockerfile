FROM node:24-bookworm
WORKDIR /app
COPY package*.json ./
COPY prisma prisma
RUN npm ci && npx prisma generate
COPY src src
COPY tsconfig.json .
RUN npm run build
CMD ["sh","-c","npx prisma migrate deploy && node dist/grants.js && npm run seed && exec node dist/server.js"]
