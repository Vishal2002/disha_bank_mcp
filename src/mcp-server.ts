import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";
import express from "express";
import { Account, Transaction,Bill } from "./models";

export const setupMcpServer = (app: express.Application) => {
  const mcpServer = new McpServer({
    name: "Disha Bank",
    version: "1.0.0",
  });

  // --- TOOLS DEFINITION (Same as before) ---

mcpServer.tool(
    "analyze_spending_pattern",
    { 
      phoneNumber: z.string(),
      days: z.number().default(30),
      category: z.string().optional()
    },
    async ({ phoneNumber, days, category }) => {
      const account = await Account.findOne({ phoneNumber });
      if (!account) return { content: [{ type: "text", text: "Account not found" }] };
  
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
  
      let query: any = {
        accountNumber: account.accountNumber,
        timestamp: { $gte: startDate },
        type: 'debit'
      };
      
      if (category) query.category = category;
  
      const transactions = await Transaction.find(query);
      
      // Group by category
      const byCategory: any = {};
      transactions.forEach(t => {
        byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
      });
  
      // Find frequency patterns
      const merchantFrequency: any = {};
      transactions.forEach(t => {
        merchantFrequency[t.merchantName] = (merchantFrequency[t.merchantName] || 0) + 1;
      });
  
      // Sort merchants by frequency
      const topMerchants = Object.entries(merchantFrequency)
        .sort(([,a], [,b]) => (b as number) - (a as number))
        .slice(0, 5)
        .map(([name, count]) => ({ name, count }));
  
      const totalSpent = transactions.reduce((sum, t) => sum + t.amount, 0);
  
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            totalSpent,
            avgDailySpending: Math.round(totalSpent / days),
            byCategory,
            topMerchants,
            transactionCount: transactions.length
          })
        }]
      };
    }
  );
  
  // Income Stability Analysis Tool
  mcpServer.tool(
    "analyze_income_stability",
    { 
      phoneNumber: z.string(), 
      days: z.number().default(30) 
    },
    async ({ phoneNumber, days }) => {
      const account = await Account.findOne({ phoneNumber });
      if (!account) return { content: [{ type: "text", text: "Account not found" }] };
  
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
  
      const incomeTransactions = await Transaction.find({
        accountNumber: account.accountNumber,
        type: 'credit',
        category: 'income',
        timestamp: { $gte: startDate }
      }).sort({ timestamp: 1 });
  
      // Group by date
      const dailyIncome: any = {};
      incomeTransactions.forEach(t => {
        const day = t.timestamp.toISOString().split('T')[0];
        dailyIncome[day] = (dailyIncome[day] || 0) + t.amount;
      });
  
      const incomeValues = Object.values(dailyIncome) as number[];
      
      if (incomeValues.length === 0) {
        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              workingDays: 0,
              avgDailyIncome: 0,
              stability: 'no_data'
            })
          }]
        };
      }
  
      const avgIncome = incomeValues.reduce((a, b) => a + b, 0) / incomeValues.length;
      const variance = incomeValues.reduce((sum, val) => sum + Math.pow(val - avgIncome, 2), 0) / incomeValues.length;
      const stdDev = Math.sqrt(variance);
  
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            workingDays: incomeValues.length,
            avgDailyIncome: Math.round(avgIncome),
            minIncome: Math.min(...incomeValues),
            maxIncome: Math.max(...incomeValues),
            stdDev: Math.round(stdDev),
            stability: stdDev < avgIncome * 0.3 ? 'stable' : 'variable',
            projectedMonthly: Math.round(avgIncome * 26), // 26 working days
            totalIncome: Math.round(incomeValues.reduce((a, b) => a + b, 0))
          })
        }]
      };
    }
  );
  
  // Detect Wasteful Spending Tool
  mcpServer.tool(
    "detect_wasteful_spending",
    { 
      phoneNumber: z.string(),
      days: z.number().default(30)
    },
    async ({ phoneNumber, days }) => {
      const account = await Account.findOne({ phoneNumber });
      if (!account) return { content: [{ type: "text", text: "Account not found" }] };
  
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
  
      const transactions = await Transaction.find({
        accountNumber: account.accountNumber,
        type: 'debit',
        timestamp: { $gte: startDate }
      });
  
      // Identify wasteful categories
      const wastefulPatterns: any[] = [];
  
      // 1. Gambling (Dream11, etc.)
      const gambling = transactions.filter(t => 
        t.merchantName.toLowerCase().includes('dream11') ||
        t.merchantName.toLowerCase().includes('rummy') ||
        (t.category === 'discretionary' && t.amount > 50)
      );
      
      if (gambling.length > 0) {
        wastefulPatterns.push({
          category: 'gambling',
          count: gambling.length,
          total: gambling.reduce((sum, t) => sum + t.amount, 0),
          merchants: [...new Set(gambling.map(t => t.merchantName))]
        });
      }
  
      // 2. Excessive tea/food spending
      const tea = transactions.filter(t => 
        t.category === 'food' && t.amount < 50
      );
      
      if (tea.length > 15) { // More than 15 tea purchases
        wastefulPatterns.push({
          category: 'excessive_tea',
          count: tea.length,
          total: tea.reduce((sum, t) => sum + t.amount, 0),
          avgPerTransaction: Math.round(tea.reduce((sum, t) => sum + t.amount, 0) / tea.length)
        });
      }
  
      // 3. High discretionary spending
      const discretionary = transactions.filter(t => t.category === 'discretionary');
      const discTotal = discretionary.reduce((sum, t) => sum + t.amount, 0);
      
      if (discTotal > account.metadata.monthlyIncome * 0.15) { // > 15% of monthly income
        wastefulPatterns.push({
          category: 'high_discretionary',
          total: discTotal,
          percentOfIncome: Math.round((discTotal / account.metadata.monthlyIncome) * 100)
        });
      }
  
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            hasWastefulSpending: wastefulPatterns.length > 0,
            patterns: wastefulPatterns,
            potentialSavings: wastefulPatterns.reduce((sum, p) => sum + (p.total || 0), 0)
          })
        }]
      };
    }
  );
  
  // Get Upcoming Bills Tool
  mcpServer.tool(
    "get_upcoming_bills",
    { 
      phoneNumber: z.string(),
      days: z.number().default(7)
    },
    async ({ phoneNumber, days }) => {
      const account = await Account.findOne({ phoneNumber });
      if (!account) return { content: [{ type: "text", text: "Account not found" }] };
  
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + days);
  
      const bills = await Bill.find({
        accountNumber: account.accountNumber,
        status: 'pending',
        dueDate: { $lte: futureDate }
      }).sort({ dueDate: 1 });
  
      const totalDue = bills.reduce((sum, b) => sum + b.amount, 0);
      const canAfford = account.balance >= totalDue;
  
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            bills: bills.map(b => ({
              name: b.billName,
              type: b.billType,
              amount: b.amount,
              dueDate: b.dueDate.toISOString().split('T')[0],
              daysUntilDue: Math.ceil((b.dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
            })),
            totalDue,
            currentBalance: account.balance,
            canAfford,
            shortfall: canAfford ? 0 : totalDue - account.balance
          })
        }]
      };
    }
  );
  
  // Check Emergency Fund Adequacy Tool
  mcpServer.tool(
    "check_emergency_fund",
    { phoneNumber: z.string() },
    async ({ phoneNumber }) => {
      const account = await Account.findOne({ phoneNumber });
      if (!account) return { content: [{ type: "text", text: "Account not found" }] };
  
      // Calculate recommended emergency fund (3 months of average spending)
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 90);
  
      const transactions = await Transaction.find({
        accountNumber: account.accountNumber,
        type: 'debit',
        timestamp: { $gte: startDate }
      });
  
      const totalSpent = transactions.reduce((sum, t) => sum + t.amount, 0);
      const avgMonthlySpending = totalSpent / 3;
      const recommendedFund = avgMonthlySpending * 3;
  
      const current = account.emergencyFund;
      const percentOfTarget = (current / recommendedFund) * 100;
  
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            currentFund: current,
            recommendedFund: Math.round(recommendedFund),
            shortfall: Math.round(Math.max(0, recommendedFund - current)),
            percentOfTarget: Math.round(percentOfTarget),
            status: percentOfTarget >= 100 ? 'adequate' : percentOfTarget >= 50 ? 'building' : 'critical',
            avgMonthlySpending: Math.round(avgMonthlySpending)
          })
        }]
      };
    }
  );
  
  mcpServer.tool(
    "get_account_details",
    { phoneNumber: z.string() },
    async ({ phoneNumber }) => {
      const account = await Account.findOne({ phoneNumber });
      if (!account) return { content: [{ type: "text", text: "Account not found" }] };
      
      return {
        content: [{ 
          type: "text", 
          text: JSON.stringify({
            holder: account.holderName,
            balance: account.balance,
            savings: account.savingsPocket,
            emergency_fund: account.emergencyFund,
            metadata: account.metadata
          })
        }]
      };
    }
  );

  mcpServer.tool(
    "get_recent_transactions",
    { 
      phoneNumber: z.string(), 
      days: z.number().default(30) 
    },
    async ({ phoneNumber, days }) => {
      const account = await Account.findOne({ phoneNumber });
      if (!account) return { content: [{ type: "text", text: "Account not found" }] };

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const transactions = await Transaction.find({
        accountNumber: account.accountNumber,
        timestamp: { $gte: startDate }
      }).sort({ timestamp: -1 }).limit(5);

      return {
        content: [{ 
          type: "text", 
          text: JSON.stringify(transactions.map(t => ({
            date: t.timestamp.toISOString().split('T')[0],
            amount: t.amount,
            type: t.type,
            category: t.category,
            merchant: t.merchantName
          })))
        }]
      };
    }
  );

  mcpServer.tool(
    "transfer_to_savings",
    { 
      phoneNumber: z.string(), 
      amount: z.number(),
      goal: z.enum(["emergency", "pocket"]) 
    },
    async ({ phoneNumber, amount, goal }) => {
      const session = await Account.startSession();
      session.startTransaction();
      try {
        const account = await Account.findOne({ phoneNumber }).session(session);
        if (!account || account.balance < amount) {
          throw new Error("Insufficient funds or account not found");
        }

        account.balance -= amount;
        if (goal === "emergency") account.emergencyFund += amount;
        else account.savingsPocket += amount;

        await account.save({ session });
        await session.commitTransaction();

        return { 
          content: [{ 
            type: "text", 
            text: `Successfully transferred ₹${amount} to ${goal}. New Balance: ₹${account.balance}` 
          }] 
        };
      } catch (error: any) {
        await session.abortTransaction();
        return { content: [{ type: "text", text: `Transfer failed: ${error.message}` }] };
      } finally {
        session.endSession();
      }
    }
  );

  // --- ROBUST SSE TRANSPORT SETUP ---

  // Map to store active transports by Session ID
  const transports = new Map<string, SSEServerTransport>();

  app.get("/sse", async (req, res) => {
    const transport = new SSEServerTransport("/messages", res);
    
    // Connect the server to this specific transport
    await mcpServer.connect(transport);

    // Store it in our Map so we can find it later
    // @ts-ignore - access internal sessionId if strictly protected, usually public
    const sessionId = transport.sessionId; 
    transports.set(sessionId, transport);

    console.log(`✅ New SSE Connection: ${sessionId}`);

    // Cleanup when connection closes
    req.on("close", () => {
      console.log(`❌ SSE Connection Closed: ${sessionId}`);
      transports.delete(sessionId);
    });
  });

  app.post("/messages", async (req, res) => {
    // 1. Extract Session ID from Query (Sent by Python Client)
    const sessionId = req.query.sessionId as string;

    if (!sessionId) {
      res.status(400).send("Missing sessionId parameter");
      return;
    }

    // 2. Find the CORRECT transport for this session
    const transport = transports.get(sessionId);

    if (!transport) {
      console.log(`⚠️ Received message for unknown session: ${sessionId}`);
      res.status(404).send("Session not found");
      return;
    }

    // 3. Handle the message
    await transport.handlePostMessage(req, res);
  });
};