import mongoose, { Schema } from 'mongoose';
import { IAccount, ITransaction, IBill } from './types';

const AccountSchema = new Schema<IAccount>({
  accountNumber: { type: String, required: true, unique: true },
  holderName: { type: String, required: true },
  phoneNumber: { type: String, required: true, unique: true },
  accountType: { type: String, enum: ['savings', 'current'], default: 'savings' },
  balance: { type: Number, default: 0 },
  savingsPocket: { type: Number, default: 0 },
  emergencyFund: { type: Number, default: 0 },
  metadata: {
    occupation: { type: String, required: true },
    monthlyIncome: { type: Number, required: true },
    familySize: { type: Number, required: true }
  }
}, { timestamps: true });

const TransactionSchema = new Schema<ITransaction>({
  transactionId: { type: String, required: true, unique: true },
  accountNumber: { type: String, required: true },
  type: { type: String, enum: ['credit', 'debit'], required: true },
  amount: { type: Number, required: true },
  category: { 
    type: String, 
    enum: ['income', 'groceries', 'bills', 'medical', 'transport', 'food', 'discretionary', 'savings'],
    required: true 
  },
  merchantName: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
  balanceAfter: { type: Number, required: true },
  description: { type: String }
}, { timestamps: true });

const BillSchema = new Schema<IBill>({
  accountNumber: { type: String, required: true },
  billName: { type: String, required: true },
  billType: { type: String, enum: ['electricity', 'mobile', 'water', 'rent', 'other'], required: true },
  amount: { type: Number, required: true },
  dueDate: { type: Date, required: true },
  recurringDay: { type: Number, required: true },
  status: { type: String, enum: ['pending', 'paid', 'overdue'], default: 'pending' }
}, { timestamps: true });

export const Account = mongoose.model<IAccount>('Account', AccountSchema);
export const Transaction = mongoose.model<ITransaction>('Transaction', TransactionSchema);
export const Bill = mongoose.model<IBill>('Bill', BillSchema);