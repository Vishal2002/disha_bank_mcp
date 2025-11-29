import { Router } from "express";
import { Transaction, Account, Bill } from "../models";
import mongoose from "mongoose";

const router = Router();


// Get all accounts
router.get('/accounts', async (req, res) => {
  try {
    const accounts = await Account.find();
    res.json({ success: true, accounts });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Get account by phone number (for MCP tool)
router.get('/accounts/:phoneNumber', async (req, res) => {
  try {
    const account = await Account.findOne({ phoneNumber: req.params.phoneNumber });
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }
    res.json({ success: true, account });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== TRANSACTIONS ====================

// Create new transaction (ACID with mongoose transactions)
router.post('/transactions', async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { accountNumber, type, amount, category, merchantName, description } = req.body;

    const account = await Account.findOne({ accountNumber }).session(session);
    if (!account) {
      throw new Error('Account not found');
    }
    
    let newBalance;
    if (type === 'debit') {
      if (account.balance < amount) {
        throw new Error('Insufficient funds');
      }
      newBalance = account.balance - amount;
    } else {
      newBalance = account.balance + amount;
    }

    const transaction = new Transaction({
      transactionId: `txn_${Date.now()}`,
      accountNumber,
      type,
      amount,
      category,
      merchantName,
      timestamp: new Date(),
      balanceAfter: newBalance,
      description
    });

    await transaction.save({ session });
    account.balance = newBalance;
    await account.save({ session });

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({ success: true, transaction, newBalance });
  } catch (error: any) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ error: error.message });
  }
});

// Get transactions for account (for MCP tool)
router.get('/transactions/:accountNumber', async (req, res) => {
  try {
    const { accountNumber } = req.params;
    const { limit = 50, category, days } = req.query;
    
    let query: any = { accountNumber };
    
    if (category) {
      query.category = category;
    }
    
    if (days) {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - Number(days));
      query.timestamp = { $gte: startDate };
    }

    const transactions = await Transaction.find(query)
      .sort({ timestamp: -1 })
      .limit(Number(limit));

    res.status(200).json({ 
      success: true, 
      count: transactions.length,
      transactions 
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Get income summary (for MCP tool)
router.get('/transactions/:accountNumber/income-summary', async (req, res) => {
  try {
    const { accountNumber } = req.params;
    const { days = 30 } = req.query;
    
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Number(days));

    const transactions = await Transaction.find({
      accountNumber,
      type: 'credit',
      category: 'income',
      timestamp: { $gte: startDate }
    });

    const totalIncome = transactions.reduce((sum, t) => sum + t.amount, 0);
    const avgDaily = totalIncome / Number(days);
    
    // Group by day of week
    const byDayOfWeek: any = {};
    transactions.forEach(t => {
      const day = t.timestamp.getDay();
      byDayOfWeek[day] = (byDayOfWeek[day] || 0) + t.amount;
    });

    res.status(200).json({
      success: true,
      period: `${days} days`,
      totalIncome,
      avgDaily,
      byDayOfWeek,
      transactionCount: transactions.length
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Get spending by category (for MCP tool)
router.get('/transactions/:accountNumber/spending/:category', async (req, res) => {
  try {
    const { accountNumber, category } = req.params;
    const { days = 30 } = req.query;
    
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Number(days));

    const transactions = await Transaction.find({
      accountNumber,
      type: 'debit',
      category,
      timestamp: { $gte: startDate }
    });

    const total = transactions.reduce((sum, t) => sum + t.amount, 0);
    const count = transactions.length;
    const avg = count > 0 ? total / count : 0;

    res.status(200).json({
      success: true,
      category,
      period: `${days} days`,
      totalSpent: total,
      transactionCount: count,
      avgPerTransaction: avg
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== BILLS ====================

// Get bills for account
router.get('/bills/:accountNumber', async (req, res) => {
  try {
    const { accountNumber } = req.params;
    const bills = await Bill.find({ accountNumber }).sort({ dueDate: 1 });
    res.status(200).json({ 
      success: true, 
      count: bills.length,
      bills 
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Get upcoming bills (for MCP tool)
router.get('/bills/:accountNumber/upcoming', async (req, res) => {
  try {
    const { accountNumber } = req.params;
    const { days = 7 } = req.query;
    
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + Number(days));

    const bills = await Bill.find({
      accountNumber,
      status: 'pending',
      dueDate: { $lte: futureDate }
    }).sort({ dueDate: 1 });

    res.status(200).json({
      success: true,
      count: bills.length,
      bills
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==================== SAVINGS ====================

// Transfer to savings/emergency fund (for MCP tool)
router.post('/accounts/:accountNumber/transfer', async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { accountNumber } = req.params;
    const { amount, destination } = req.body; // destination: 'savings' or 'emergency'

    const account = await Account.findOne({ accountNumber }).session(session);
    if (!account) {
      throw new Error('Account not found');
    }

    if (account.balance < amount) {
      throw new Error('Insufficient balance');
    }

    account.balance -= amount;
    if (destination === 'emergency') {
      account.emergencyFund += amount;
    } else {
      account.savingsPocket += amount;
    }

    await account.save({ session });

    // Create transaction record
    const transaction = new Transaction({
      transactionId: `txn_${Date.now()}`,
      accountNumber,
      type: 'debit',
      amount,
      category: 'savings',
      merchantName: `Transfer to ${destination}`,
      timestamp: new Date(),
      balanceAfter: account.balance,
      description: `Savings transfer to ${destination} fund`
    });

    await transaction.save({ session });
    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      success: true,
      message: `Transferred ₹${amount} to ${destination}`,
      newBalance: account.balance,
      savingsPocket: account.savingsPocket,
      emergencyFund: account.emergencyFund
    });
  } catch (error: any) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ error: error.message });
  }
});

export default router;