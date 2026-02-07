require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');

const seedUsers = [
  { name: 'Annie Abrahamyan', email: 'annie@example.com', password: 'password123' },
  { name: 'Alice Johnson', email: 'alice@example.com', password: 'password123' },
  { name: 'Bob Williams', email: 'bob@example.com', password: 'password123' },
  { name: 'Carol Davis', email: 'carol@example.com', password: 'password123' },
];

const seed = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 30000,
      maxPoolSize: 10,
    });
    console.log('✅ Connected to MongoDB');

    // Clear existing users
    await User.deleteMany({});
    console.log('🗑️  Cleared existing users');

    // Insert seed users
    const created = await User.insertMany(seedUsers);
    console.log(`✅ Seeded ${created.length} users:`);
    created.forEach((user) => {
      console.log(`   - ${user.name} (${user.email})`);
    });

    console.log('\n📝 You can now sign in with any of these email/password combinations.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed error:', error && (error.stack || error.message || error));
    process.exit(1);
  }
};

seed();
