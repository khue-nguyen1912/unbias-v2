const mongoose = require('mongoose');
require('dotenv').config();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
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