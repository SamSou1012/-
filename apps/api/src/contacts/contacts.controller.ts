import { Controller, Get, Post, Body, Request } from '@nestjs/common';
import { ContactsService } from './contacts.service';

@Controller('contacts')
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  // 获取所有联系人
  @Get()
  async getContacts(@Request() req) {
    const userId = 1; // 模拟当前用户 ID
    return this.contactsService.getContacts(userId);
  }

  // 创建联系人
  @Post()
  async createContact(@Body() body, @Request() req) {
    const userId = 1; // 模拟当前用户 ID
    return this.contactsService.createContact(userId, body);
  }

  // 创建示例联系人
  @Get('sample')
  async createSampleContacts() {
    return this.contactsService.createSampleContacts();
  }
}