const mongoose = require('mongoose');

const connectDB = async (uri = process.env.MONGO_URI) => {
  try {
    await mongoose.connect(uri);
    console.log('MongoDB Connected');
  } catch (error) {
    console.error('DB Connection Failed:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
