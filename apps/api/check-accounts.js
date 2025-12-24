const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function checkAccounts() {
  try {
    console.log('Checking Account table...');
    const accounts = await prisma.account.findMany({
      select: {
        id: true,
        name: true,
        parentId: true,
        type: true
      },
      orderBy: [
        { parentId: 'asc' },
        { name: 'asc' }
      ]
    });
    
    console.log('\n=== Account Table ===');
    console.log(`Total accounts: ${accounts.length}`);
    console.log('\nRoot Accounts (parentId: null):');
    accounts.filter(acc => acc.parentId === null).forEach(acc => {
      console.log(`- ID: ${acc.id}, Name: ${acc.name}, Type: ${acc.type}`);
    });
    
    console.log('\nAll Accounts:');
    accounts.forEach(acc => {
      console.log(`- ID: ${acc.id}, Name: ${acc.name}, Parent: ${acc.parentId}, Type: ${acc.type}`);
    });
    
    // Check for duplicate root account names
    const rootAccounts = accounts.filter(acc => acc.parentId === null);
    const rootAccountNames = rootAccounts.map(acc => acc.name);
    const duplicateRootNames = [...new Set(rootAccountNames.filter((name, index) => rootAccountNames.indexOf(name) !== index))];
    
    if (duplicateRootNames.length > 0) {
      console.log('\n⚠️  Duplicate root account names found:', duplicateRootNames);
    } else {
      console.log('\n✅ No duplicate root account names found');
    }
    
    // Also check Contact table
    console.log('\n=== Contact Table ===');
    const contacts = await prisma.contact.findMany();
    console.log(`Total contacts: ${contacts.length}`);
    contacts.forEach(contact => {
      console.log(`- ID: ${contact.id}, Name: ${contact.name}, Type: ${contact.type}, Description: ${contact.description}`);
    });
    
  } catch (error) {
    console.error('Error checking accounts:', error);
  } finally {
    await prisma.$disconnect();
  }
}

checkAccounts();