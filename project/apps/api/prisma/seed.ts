import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// GnuCash 风格的初始科目树
const initialAccounts = [
  // 根科目 - 资产
  {
    name: '资产',
    type: 'ASSET',
    description: '资产',
    children: [
      {
        name: '流动资产',
        type: 'ASSET',
        description: '流动资产',
        children: [
          {
            name: '招商银行',
            type: 'ASSET',
            description: '招商银行账户',
          },
          {
            name: '库存现金',
            type: 'ASSET',
            description: '库存现金',
          }
        ]
      }
    ]
  },
  // 根科目 - 负债
  {
    name: '负债',
    type: 'LIABILITY',
    description: '负债',
    children: [
      {
        name: '流动负债',
        type: 'LIABILITY',
        description: '流动负债',
      }
    ]
  },
  // 根科目 - 权益
  {
    name: '权益',
    type: 'EQUITY',
    description: '权益',
    children: [
      {
        name: '期初权益',
        type: 'EQUITY',
        description: '期初权益',
      }
    ]
  },
  // 根科目 - 收入
  {
    name: '收入',
    type: 'INCOME',
    description: '收入',
    children: [
      {
        name: '营业收入',
        type: 'INCOME',
        description: '营业收入',
      }
    ]
  },
  // 根科目 - 支出
  {
    name: '支出',
    type: 'EXPENSE',
    description: '支出',
    children: [
      {
        name: '营业支出',
        type: 'EXPENSE',
        description: '营业支出',
        children: [
          {
            name: '餐饮费',
            type: 'EXPENSE',
            description: '餐饮费用',
          }
        ]
      }
    ]
  }
];

async function createAccount(userId: number, account: any, parentId?: number) {
  const createdAccount = await prisma.account.create({
    data: {
      name: account.name,
      type: account.type,
      description: account.description,
      parentId,
      userId,
    },
  });

  if (account.children && account.children.length > 0) {
    for (const child of account.children) {
      await createAccount(userId, child, createdAccount.id);
    }
  }

  return createdAccount;
}

async function main() {
  // 创建默认用户
  const user = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      name: '管理员',
    },
  });

  console.log('创建默认用户:', user);

  // 创建初始科目树
  console.log('创建初始科目树...');
  for (const account of initialAccounts) {
    await createAccount(user.id, account);
  }

  console.log('初始科目树创建完成！');
  
  // 创建示例联系人
  console.log('创建示例联系人...');
  const contacts = [
    { name: '华为贸易有限公司', type: '供应商', phone: '13800138000' },
    { name: '张三', type: '客户', phone: '13900139000' }
  ];
  
  for (const contact of contacts) {
    await prisma.contact.create({
      data: {
        ...contact,
        userId: user.id
      }
    });
  }
  
  console.log('示例联系人创建完成！');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });