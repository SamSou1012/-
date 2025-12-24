import { Controller, Get, Post, Body, Patch, Param, Delete, Request } from '@nestjs/common';
import { AccountsService } from './accounts.service';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  // 1. 获取所有科目列表
  @Get()
  async getAccounts(@Request() req) {
    const userId = 1; // 模拟当前用户 ID
    return this.accountsService.getAccounts(userId);
  }

  // 2. 获取树形结构的科目（用于左侧菜单展示）
  @Get('tree')
  async getAccountTree(@Request() req) {
    const userId = 1;
    return this.accountsService.getAccountTree(userId);
  }

  // 3. 新增科目（例如在“资产”下增加“支付宝”）
  @Post()
  async createAccount(@Body() createAccountDto: { name: string; type: string; parentId?: number; currency: string }) {
    const userId = 1;
    return this.accountsService.createAccount(userId, createAccountDto);
  }

  // 4. 修改科目
  @Patch(':id')
  async updateAccount(
    @Param('id') id: string,
    @Body() updateAccountDto: { name?: string; parentId?: number }
  ) {
    return this.accountsService.updateAccount(+id, updateAccountDto);
  }

  // 5. 删除科目
  @Delete(':id')
  async removeAccount(@Param('id') id: string) {
    return this.accountsService.removeAccount(+id);
  }
  
  // 6. 重置所有账户余额
  @Post('reset-balances')
  async resetBalances(@Body() body: { balance: number }) {
    return this.accountsService.resetBalances(body.balance || 0);
  }
}