FROM node:20-slim

# Install Playwright dependencies
RUN npx playwright install-deps chromium

WORKDIR /app

COPY package*.json ./
RUN npm install

# Install Playwright browser
RUN npx playwright install chromium

COPY . .
RUN npm run build

EXPOSE 4000

CMD ["npm", "start"]
