FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY showroom.cjs ./
COPY lib ./lib
COPY admin ./admin
COPY dist ./dist
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "showroom.cjs"]
