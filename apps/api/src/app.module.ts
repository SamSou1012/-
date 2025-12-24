import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { TransactionsModule } from './transactions/transactions.module';
import { AccountsModule } from './accounts/accounts.module';
import { ContactsModule } from './contacts/contacts.module';

@Module({
  imports: [PrismaModule, TransactionsModule, AccountsModule, ContactsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}