# Use a Node.js base image
FROM node:18-alpine

# Set working directory inside the container
WORKDIR /app

# Copy package.json & package-lock.json first (optimization)
COPY package*.json ./

# Install Node dependencies inside container
RUN npm install

# Copy rest of the project files
COPY . .

# Expose port for the API
EXPOSE 3000

# Command to start the server
CMD ["node", "server.js"]
