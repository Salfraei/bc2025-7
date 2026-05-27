FROM node:18-alpine

WORKDIR /app

# Копіюємо лише файли маніфесту залежностей
COPY package*.json ./

# Встановлюємо ТІЛЬКИ production-залежності (пропускаємо nodemon)
RUN npm install --omit=dev

# Копіюємо весь інший код проєкту
COPY . .

# Відкриваємо виключно порт самого вебсервера
EXPOSE 3000

# Запускаємо сервер у штатному режимі (node main.js)
CMD ["npm", "start"]