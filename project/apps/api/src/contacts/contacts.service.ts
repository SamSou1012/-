import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ContactsService {
  constructor(private prisma: PrismaService) {}

  // 获取所有联系人
  async getContacts(userId: number) {
    return this.prisma.contact.findMany({
      where: { userId },
    });
  }

  // 创建联系人
  async createContact(userId: number, data: {
    name: string;
    type: string;
    phone?: string;
  }) {
    return this.prisma.contact.create({
      data: {
        ...data,
        userId,
      },
    });
  }

  // 创建示例联系人
  async createSampleContacts() {
    const userId = 1;
    
    // 检查是否已经存在示例联系人
    const existingContacts = await this.prisma.contact.findMany({
      where: { userId },
    });
    
    if (existingContacts.length === 0) {
      // 创建示例供应商
      await this.prisma.contact.create({
        data: {
          name: '华为贸易有限公司',
          type: '供应商',
          phone: '13800138000',
          userId,
        },
      });
      
      // 创建示例客户
      await this.prisma.contact.create({
        data: {
          name: '个人客户（张三）',
          type: '客户',
          phone: '13900139000',
          userId,
        },
      });
    }
    
    return this.getContacts(userId);
  }
}