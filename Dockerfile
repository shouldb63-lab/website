# Simple container (runs backend, serves frontend static)
FROM node:18-alpine
WORKDIR /app
COPY backend/package.json backend/package-lock.json* ./backend/
COPY backend ./backend
COPY frontend ./frontend
WORKDIR /app/backend
RUN npm install --production
ENV PORT=3000
EXPOSE 3000
CMD ["node","app.js"]
