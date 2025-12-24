import { Controller, Post, Get, Param, Body, Request, Delete } from '@nestjs/common';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  async createTransaction(@Body() body, @Request() req) {
    // 模拟获取当前用户 ID，实际项目中应从认证中获取
    const userId = 1;
    return this.transactionsService.createTransaction(userId, body);
  }

  @Get()
  async getTransactions(@Request() req) {
    // 模拟获取当前用户 ID，实际项目中应从认证中获取
    const userId = 1;
    return this.transactionsService.getTransactions(userId);
  }

  @Get(':id')
  async getTransactionById(@Param('id') id: string, @Request() req) {
    // 模拟获取当前用户 ID，实际项目中应从认证中获取
    const userId = 1;
    return this.transactionsService.getTransactionById(userId, parseInt(id));
  }
  
  // 清除所有交易记录
  @Delete('clear')
  async clearTransactions() {
    return this.transactionsService.clearTransactions();
  }
}
