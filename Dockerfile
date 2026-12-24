FROM node:24-alpine

# The sqlite3 tool runs the ETL.
RUN apk add --no-cache sqlite

# Build the database from data.tsv with the SQL files. -bail stops at the first error.
WORKDIR /build
COPY data ./data
COPY sql ./sql
RUN mkdir /db \
 && sqlite3 -bail /db/top500.db < sql/01_create_tables.sql \
 && sqlite3 -bail /db/top500.db < sql/02_etl.sql \
 && sqlite3 -bail /db/top500.db < sql/03_verify.sql

# Install the packages first, so Docker can reuse this step when only our code changes.
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci --omit=dev

# Copy the web application.
COPY app ./

ENV DB_PATH=/db/top500.db
EXPOSE 3000
CMD ["node", "server.js"]
