import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface CreateSplitDto {
  amount: number;
  memo?: string;
  accountId: number;
}

interface CreateTransactionDto {
  description?: string;
  date?: Date;
  splits: CreateSplitDto[];
  number?: string;
  currency?: string;
}

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async createTransaction(userId: number, dto: CreateTransactionDto) {
    // 1. 校验分录数量，至少需要两个分录
    if (dto.splits.length < 2) {
      throw new BadRequestException('一笔交易必须至少包含两个分录');
    }

    // 2. 校验所有分录的金额总和是否为 0（复式记账原则）
    const totalAmount = dto.splits.reduce((sum, split) => sum + split.amount, 0);
    if (totalAmount !== 0) {
      throw new BadRequestException('所有分录的金额总和必须为 0（复式记账原则）');
      
    }

    // 3. 使用数据库事务确保所有操作原子性
      const result = await this.prisma.$transaction(async (prisma) => {
        // 3.1 创建交易记录
        const transaction = await prisma.transaction.create({
          data: {
            number: dto.number,
            description: dto.description,
            date: dto.date || new Date(),
            currency: dto.currency || 'CNY',
            userId,
          },
        });

        // 3.2 为每个分录创建对应的 Split 记录并更新账户余额
        for (const split of dto.splits) {
          // 创建 split
          await prisma.split.create({
            data: {
              amount: split.amount,
              memo: split.memo,
              transactionId: transaction.id,
              accountId: split.accountId,
            },
          });

          // 更新账户余额
          const account = await prisma.account.findUnique({
            where: { id: split.accountId },
          });

          if (!account) {
            throw new BadRequestException(`账户 ${split.accountId} 不存在`);
          }

          // 计算更新后的余额：资产/支出类账户，增加金额；负债/权益/收入类账户，减少金额
          const updatedBalance = this.calculateUpdatedBalance(
            account.balance,
            split.amount,
            account.type
          );

          // 更新账户余额
          await prisma.account.update({
            where: { id: split.accountId },
            data: { balance: updatedBalance },
          });
        }

      // 3.3 返回完整的交易记录，包含所有分录
      return await prisma.transaction.findUnique({
        where: { id: transaction.id },
        include: { splits: { include: { account: true } } },
      });
    });

    return result;
  }

  // 计算更新后的账户余额
  private calculateUpdatedBalance(currentBalance: any, amount: number, accountType: string): number {
    // 将 currentBalance 转换为数字
    const balance = parseFloat(currentBalance.toString());
    
    switch (accountType) {
      case 'ASSET':
      case 'EXPENSE':
        // 资产和支出类账户：增加金额
        return balance + amount;
      case 'LIABILITY':
      case 'EQUITY':
      case 'INCOME':
        // 负债、权益和收入类账户：减少金额
        return balance - amount;
      default:
        return balance + amount;
    }
  }

  // 获取所有交易记录
  async getTransactions(userId: number) {
    return this.prisma.transaction.findMany({
      where: { userId },
      include: { splits: { include: { account: true } } },
      orderBy: { date: 'desc' },
    });
  }

  // 获取单个交易记录
  async getTransactionById(userId: number, id: number) {
    return this.prisma.transaction.findUnique({
      where: { id, userId },
      include: { splits: { include: { account: true } } },
    });
  }
  
  // 清除所有交易记录
  async clearTransactions() {
    // 先删除Split记录，再删除Transaction记录
    await this.prisma.$executeRaw`DELETE FROM "Split"`;
    await this.prisma.$executeRaw`DELETE FROM "Transaction"`;
    return { message: '所有交易记录已清除' };
  }
}
