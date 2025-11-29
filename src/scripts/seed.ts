import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { Account, Transaction } from '../models';

dotenv.config();

// Config
const USER_PHONE = "9876543210";
const DAYS_HISTORY = 90;

// Spending Habits for "Raju"
const HABITS = [
  { merchant: "Sharma Tea Stall", amount: 15, category: "food", type: "debit", chance: 0.8 }, // High frequency
  { merchant: "Dream11", amount: 100, category: "discretionary", type: "debit", chance: 0.1 }, // Gambling
  { merchant: "Jio Recharge", amount: 299, category: "bills", type: "debit", chance: 0.0 }, // Monthly (handled separately)
  { merchant: "Local Kirana", amount: 250, category: "groceries", type: "debit", chance: 0.2 },
];

async function seed() {
  await mongoose.connect(process.env.MONGO_URI!);
  console.log("Connected. Clearing old data...");
  await Account.deleteMany({});
  await Transaction.deleteMany({});

  // 1. Create Raju's Account
  const raju = await Account.create({
    accountNumber: "ACC" + Date.now(),
    holderName: "Raju Kumar",
    phoneNumber: USER_PHONE,
    balance: 5200,
    savingsPocket: 1500,
    emergencyFund: 500,
    metadata: {
      occupation: "Rickshaw Driver",
      monthlyIncome: 18000,
      familySize: 4
    }
  });
  console.log("Created Raju's Account");

  // 2. Generate 90 Days of History
  const transactions = [];
  
  for (let i = DAYS_HISTORY; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i); // Go back 'i' days
    
    // Daily Income (Randomized)
    const isWorkingDay = Math.random() > 0.1; // 10% days off
    if (isWorkingDay) {
      const dailyIncome = 600 + Math.floor(Math.random() * 400); // ₹600 - ₹1000
      transactions.push({
        transactionId: `TXN_IN_${i}`,
        accountNumber: raju.accountNumber,
        type: 'credit',
        amount: dailyIncome,
        category: 'income',
        merchantName: 'Daily Rides Cash',
        timestamp: date,
        balanceAfter: 0 // Will calc later
      });
    }

    // Daily Expenses
    HABITS.forEach((habit, idx) => {
      if (Math.random() < habit.chance) {
        transactions.push({
          transactionId: `TXN_OUT_${i}_${idx}`,
          accountNumber: raju.accountNumber,
          type: habit.type,
          amount: habit.amount,
          category: habit.category,
          merchantName: habit.merchant,
          timestamp: date,
          balanceAfter: 0
        });
      }
    });

    // Monthly Bills (Simulated on 1st of month)
    if (date.getDate() === 1) {
       transactions.push({
          transactionId: `TXN_BILL_${i}`,
          accountNumber: raju.accountNumber,
          type: 'debit',
          amount: 2500,
          category: 'bills',
          merchantName: 'Room Rent',
          timestamp: date,
          balanceAfter: 0
       });
    }
  }

  await Transaction.insertMany(transactions);
  
  console.log(`Seeded ${transactions.length} transactions.`);
  process.exit(0);
}

seed();