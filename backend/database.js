const mongoose = require('mongoose');
require('dotenv').config();

const connectDB = async () => {
  try {
    // If no MongoDB URI is provided in env, skip connecting in dev.
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      console.warn('⚠️ process.env.MONGODB_URI not set — skipping MongoDB connect (development mode)');
      return;
    }

    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 30000,
      maxPoolSize: 10,
    });
    console.log('✅ MongoDB Atlas Connected Successfully!');
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error);
    // In development, don't exit the process — allow the server to start
    // and handle missing DB gracefully. Remove the next line if you want
    // the process to quit on DB connection errors in production.
    // process.exit(1);
  }
};

module.exports = connectDB;