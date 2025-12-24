import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  // 1. 获取所有科目列表，包含完整的层级关系和余额汇总
  async getAccounts(userId: number) {
    const accounts = await this.prisma.account.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
    
    // 返回扁平化的账户列表，包含所有账户信息
    return accounts;
  }

  // 2. 获取树形结构的科目（用于左侧菜单展示）
  async getAccountTree(userId: number) {
    const accounts = await this.getAccounts(userId);
    return this.buildAccountTree(accounts);
  }

  // 2. 创建新科目
  async createAccount(userId: number, data: { name: string; type: string; parentId?: number; currency: string }) {
    // 检查是否是根科目（没有parentId）
    if (data.parentId === null || data.parentId === undefined) {
      // 检查该名称的根科目是否已经存在
      const existingRootAccount = await this.prisma.account.findFirst({
        where: {
          userId,
          name: data.name,
          parentId: null,
        },
      });
      
      if (existingRootAccount) {
        throw new Error(`已存在名称为 ${data.name} 的根科目，不能重复创建`);
      }
    } else {
      // 检查同一父科目下是否已存在同名子科目
      const existingChildAccount = await this.prisma.account.findFirst({
        where: {
          userId,
          name: data.name,
          parentId: data.parentId,
        },
      });
      
      if (existingChildAccount) {
        throw new Error(`在同一父科目下已存在名称为 ${data.name} 的子科目，不能重复创建`);
      }
    }
    
    return this.prisma.account.create({
      data: { ...data, userId },
    });
  }

  // 3. 修改科目
  async updateAccount(id: number, data: { name?: string; parentId?: number }) {
    return this.prisma.account.update({
      where: { id },
      data,
    });
  }

  // 4. 删除科目
  async removeAccount(id: number) {
    // 简单检查：如果有子科目，不让删
    const children = await this.prisma.account.findMany({ where: { parentId: id } });
    if (children.length > 0) throw new Error('请先删除子科目');
    
    return this.prisma.account.delete({ where: { id } });
  }
  
  // 5. 重置所有账户余额
  async resetBalances(balance: number = 0) {
    return this.prisma.account.updateMany({
      data: { balance },
    });
  }

  // 核心：最基础的树形转换
  private buildAccountTree(accounts: any[]): any[] {
    const accountMap: Record<number, any> = {};
    const rootAccounts: any[] = [];

    accounts.forEach(account => {
      accountMap[account.id] = { ...account, children: [] };
    });

    accounts.forEach(account => {
      const current = accountMap[account.id];
      if (account.parentId) {
        const parent = accountMap[account.parentId];
        if (parent) {
          parent.children.push(current);
        }
      } else {
        rootAccounts.push(current);
      }
    });

    return rootAccounts;
  }
}