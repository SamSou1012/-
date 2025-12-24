import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // 临时API端点：生成演示数据
  @Get('generate-demo-data')
  async generateDemoData() {
    return this.appService.generateDemoData();
  }
}