const mongoose = require('mongoose');
require('dotenv').config();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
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