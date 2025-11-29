import express from 'express';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import router from './routes/index';
import { setupMcpServer } from './mcp-server';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/disha_bank';

// Middleware
setupMcpServer(app);
app.use(express.json());
app.use('/api/v1', router);


// MongoDB Connection
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB connected successfully');
    
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  });

// Routes
app.get('/', (req, res) => {
  res.json({ 
    service: 'Disha Dummy Bank',
    status: 'running',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});




process.on('SIGINT', async () => {
  await mongoose.disconnect();
  console.log('MongoDB disconnected');
  process.exit(0);
});
