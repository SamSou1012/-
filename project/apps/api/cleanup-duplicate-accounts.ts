import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function cleanupDuplicateAccounts() {
  try {
    console.log('开始清理重复科目...');
    
    // 获取所有根科目（没有parentId的科目）
    const rootAccounts = await prisma.account.findMany({
      where: { parentId: null },
      orderBy: { createdAt: 'asc' }
    });
    
    console.log('找到根科目:', rootAccounts.length, '个');
    
    // 按类型分组，找出重复的根科目
    const accountsByType: Record<string, typeof rootAccounts> = {};
    rootAccounts.forEach(account => {
      if (!accountsByType[account.type]) {
        accountsByType[account.type] = [];
      }
      accountsByType[account.type].push(account);
    });
    
    // 遍历每个类型，保留第一个根科目，删除其他重复的根科目
    for (const [type, accounts] of Object.entries(accountsByType)) {
      if (accounts.length > 1) {
        console.log(`类型 ${type} 有 ${accounts.length} 个重复根科目，保留第一个，删除其他`);
        
        // 保留第一个根科目（按创建时间排序）
        const mainAccount = accounts[0];
        const duplicateAccounts = accounts.slice(1);
        
        // 更新重复根科目的子科目，使其指向保留的根科目
        for (const duplicateAccount of duplicateAccounts) {
          console.log(`处理重复根科目: ${duplicateAccount.name} (id: ${duplicateAccount.id})`);
          
          // 查找该重复根科目的子科目
          const children = await prisma.account.findMany({
            where: { parentId: duplicateAccount.id }
          });
          
          console.log(`找到 ${children.length} 个子科目，将它们的parentId更新为 ${mainAccount.id}`);
          
          // 更新子科目的parentId
          for (const child of children) {
            await prisma.account.update({
              where: { id: child.id },
              data: { parentId: mainAccount.id }
            });
          }
          
          // 删除重复的根科目
          await prisma.account.delete({
            where: { id: duplicateAccount.id }
          });
          
          console.log(`已删除重复根科目: ${duplicateAccount.name} (id: ${duplicateAccount.id})`);
        }
      }
    }
    
    console.log('重复科目清理完成！');
    
    // 检查Contact表
    const contacts = await prisma.contact.findMany();
    console.log('Contact表中现有联系人:', contacts.length, '个');
    
    // 如果没有联系人，添加示例数据
    if (contacts.length === 0) {
      console.log('添加示例联系人...');
      await prisma.contact.createMany({
        data: [
          { name: '华为贸易有限公司', type: '供应商', phone: '13800138000', userId: 1 },
          { name: '张三', type: '客户', phone: '13900139000', userId: 1 }
        ]
      });
      console.log('已添加示例联系人');
    }
    
  } catch (error) {
    console.error('清理过程中出错:', error);
  } finally {
    await prisma.$disconnect();
  }
}

cleanupDuplicateAccounts();
