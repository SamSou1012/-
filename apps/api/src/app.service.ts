import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}
  
  getHello(): string {
    return '财务管理系统 API';
  }

  // 生成演示数据的临时方法
  async generateDemoData() {
    // 使用数据库事务确保所有操作原子性
    return this.prisma.$transaction(async (prisma) => {
      // 1. 确保基础科目存在
      let stockAccount = await prisma.account.findFirst({ where: { name: '库存商品' } });
      let bankAccount = await prisma.account.findFirst({ where: { name: '招商银行' } });
      let incomeAccount = await prisma.account.findFirst({ where: { name: '营业收入' } });
      let expenseAccount = await prisma.account.findFirst({ where: { name: '办公费用' } });
      
      // 如果科目不存在，创建它们
      if (!stockAccount) {
        const assetRoot = await prisma.account.findFirst({ where: { name: '资产', type: 'ASSET', parentId: null } });
        const currentAsset = await prisma.account.findFirst({ where: { name: '流动资产', type: 'ASSET' } });
        
        stockAccount = await prisma.account.create({
          data: {
            name: '库存商品',
            type: 'ASSET',
            balance: 0,
            currency: 'CNY',
            userId: 1,
            parentId: currentAsset?.id || assetRoot?.id || undefined,
            description: 'COST:50;STOCK:0'
          }
        });
      }
      
      if (!bankAccount) {
        const assetRoot = await prisma.account.findFirst({ where: { name: '资产', type: 'ASSET', parentId: null } });
        const currentAsset = await prisma.account.findFirst({ where: { name: '流动资产', type: 'ASSET' } });
        
        bankAccount = await prisma.account.create({
          data: {
            name: '招商银行',
            type: 'ASSET',
            balance: 0,
            currency: 'CNY',
            userId: 1,
            parentId: currentAsset?.id || assetRoot?.id || undefined
          }
        });
      }
      
      if (!incomeAccount) {
        const incomeRoot = await prisma.account.findFirst({ where: { name: '收入', type: 'INCOME', parentId: null } });
        
        incomeAccount = await prisma.account.create({
          data: {
            name: '营业收入',
            type: 'INCOME',
            balance: 0,
            currency: 'CNY',
            userId: 1,
            parentId: incomeRoot?.id
          }
        });
      }
      
      if (!expenseAccount) {
        const expenseRoot = await prisma.account.findFirst({ where: { name: '支出', type: 'EXPENSE', parentId: null } });
        const operatingExpense = await prisma.account.findFirst({ where: { name: '营业支出', type: 'EXPENSE' } });
        
        expenseAccount = await prisma.account.create({
          data: {
            name: '办公费用',
            type: 'EXPENSE',
            balance: 0,
            currency: 'CNY',
            userId: 1,
            parentId: operatingExpense?.id || expenseRoot?.id || undefined
          }
        });
      }
      
      // 2. 创建三笔交易
      
      // 交易1：采购：[供应商A] 采购咖啡豆 (100斤)，金额 5000（资产:库存 ← 资产:银行）
      const transaction1 = await prisma.transaction.create({
        data: {
          description: '[供应商A] 采购咖啡豆 (100斤)',
          date: new Date(),
          currency: 'CNY',
          userId: 1
        }
      });
      
      await prisma.split.createMany({
        data: [
          { amount: 5000, memo: '转入', transactionId: transaction1.id, accountId: stockAccount.id },
          { amount: -5000, memo: '转出', transactionId: transaction1.id, accountId: bankAccount.id }
        ]
      });
      
      // 更新账户余额
      await prisma.account.update({ where: { id: stockAccount.id }, data: { balance: { increment: 5000 } } });
      await prisma.account.update({ where: { id: bankAccount.id }, data: { balance: { decrement: 5000 } } });
      
      // 交易2：销售：[客户B] 销售成品，金额 200（资产:银行 ← 收入:营业收入）
      const transaction2 = await prisma.transaction.create({
        data: {
          description: '[客户B] 销售成品',
          date: new Date(),
          currency: 'CNY',
          userId: 1
        }
      });
      
      await prisma.split.createMany({
        data: [
          { amount: 200, memo: '转入', transactionId: transaction2.id, accountId: bankAccount.id },
          { amount: -200, memo: '转出', transactionId: transaction2.id, accountId: incomeAccount.id }
        ]
      });
      
      // 更新账户余额
      await prisma.account.update({ where: { id: bankAccount.id }, data: { balance: { increment: 200 } } });
      await prisma.account.update({ where: { id: incomeAccount.id }, data: { balance: { decrement: 200 } } });
      
      // 交易3：损耗：购买纸张，金额 50（支出:办公 ← 资产:银行）
      const transaction3 = await prisma.transaction.create({
        data: {
          description: '购买纸张',
          date: new Date(),
          currency: 'CNY',
          userId: 1
        }
      });
      
      await prisma.split.createMany({
        data: [
          { amount: 50, memo: '转入', transactionId: transaction3.id, accountId: expenseAccount.id },
          { amount: -50, memo: '转出', transactionId: transaction3.id, accountId: bankAccount.id }
        ]
      });
      
      // 更新账户余额
      await prisma.account.update({ where: { id: expenseAccount.id }, data: { balance: { increment: 50 } } });
      await prisma.account.update({ where: { id: bankAccount.id }, data: { balance: { decrement: 50 } } });
      
      return {
        message: '演示数据生成成功',
        transactions: [transaction1, transaction2, transaction3],
        accounts: [stockAccount, bankAccount, incomeAccount, expenseAccount]
      };
    });
  }
}