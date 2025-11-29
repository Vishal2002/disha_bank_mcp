import { Document } from 'mongoose';

export interface IAccount extends Document {
  accountNumber: string;
  holderName: string;
  phoneNumber: string;
  accountType: 'savings' | 'current';
  balance: number;
  savingsPocket: number;
  emergencyFund: number;
  metadata: {
    occupation: string;
    monthlyIncome: number;
    familySize: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface ITransaction extends Document {
  transactionId: string;
  accountNumber: string;
  type: 'credit' | 'debit';
  amount: number;
  category: 'income' | 'groceries' | 'bills' | 'medical' | 'transport' | 'food' | 'discretionary' | 'savings';
  merchantName: string;
  timestamp: Date;
  balanceAfter: number;
  description?: string;
}

export interface IBill extends Document {
  accountNumber: string;
  billName: string;
  billType: 'electricity' | 'mobile' | 'water' | 'rent' | 'other';
  amount: number;
  dueDate: Date;
  recurringDay: number;
  status: 'pending' | 'paid' | 'overdue';
  createdAt: Date;
}