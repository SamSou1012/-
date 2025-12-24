const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function cleanupDuplicateSubaccounts() {
  try {
    console.log('Starting cleanup of duplicate subaccounts...');
    
    // Get all accounts
    const accounts = await prisma.account.findMany({
      select: {
        id: true,
        name: true,
        parentId: true,
        type: true
      },
      orderBy: [
        { parentId: 'asc' },
        { name: 'asc' },
        { id: 'asc' }
      ]
    });
    
    // Group accounts by parentId and name to find duplicates
    const accountGroups = new Map();
    
    accounts.forEach(account => {
      if (account.parentId === null) return; // Skip root accounts (already checked)
      
      const key = `${account.parentId}-${account.name}`;
      if (!accountGroups.has(key)) {
        accountGroups.set(key, []);
      }
      accountGroups.get(key).push(account);
    });
    
    // Process each group to keep only the oldest account (smallest ID) and delete duplicates
    let deletedCount = 0;
    
    for (const [key, groupAccounts] of accountGroups.entries()) {
      if (groupAccounts.length <= 1) continue; // No duplicates
      
      console.log(`\nFound duplicates for ${key}: ${groupAccounts.map(a => a.id).join(', ')}`);
      
      // Sort by ID ascending, keep the first one (oldest), delete others
      groupAccounts.sort((a, b) => a.id - b.id);
      const accountsToDelete = groupAccounts.slice(1);
      
      for (const accountToDelete of accountsToDelete) {
        console.log(`Deleting duplicate account: ID=${accountToDelete.id}, Name=${accountToDelete.name}, Parent=${accountToDelete.parentId}`);
        
        // First, check if this account has any children that need to be reassigned
        const children = await prisma.account.findMany({
          where: { parentId: accountToDelete.id }
        });
        
        if (children.length > 0) {
          // Reassign children to the kept account (first in group)
          const keptAccount = groupAccounts[0];
          console.log(`Reassigning ${children.length} children from ${accountToDelete.id} to ${keptAccount.id}`);
          
          await prisma.account.updateMany({
            where: { parentId: accountToDelete.id },
            data: { parentId: keptAccount.id }
          });
        }
        
        // Delete the duplicate account
        await prisma.account.delete({ where: { id: accountToDelete.id } });
        deletedCount++;
      }
    }
    
    console.log(`\n✅ Cleanup completed. Deleted ${deletedCount} duplicate subaccounts.`);
    
    // Verify the cleanup result
    const updatedAccounts = await prisma.account.findMany({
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
    
    console.log(`\n=== Updated Account Structure ===`);
    console.log(`Total accounts: ${updatedAccounts.length}`);
    
    // Check for any remaining duplicates
    const remainingGroups = new Map();
    updatedAccounts.forEach(account => {
      if (account.parentId === null) return;
      const key = `${account.parentId}-${account.name}`;
      if (!remainingGroups.has(key)) {
        remainingGroups.set(key, []);
      }
      remainingGroups.get(key).push(account);
    });
    
    const remainingDuplicates = Array.from(remainingGroups.values()).filter(group => group.length > 1);
    if (remainingDuplicates.length === 0) {
      console.log('✅ No remaining duplicate subaccounts found!');
    } else {
      console.log(`⚠️  Still found ${remainingDuplicates.length} groups with duplicate subaccounts:`);
      remainingDuplicates.forEach(group => {
        console.log(`- ${group[0].parentId}-${group[0].name}: ${group.map(a => a.id).join(', ')}`);
      });
    }
    
    // Display the final account structure
    console.log(`\n=== Final Account Structure ===`);
    updatedAccounts.forEach(account => {
      const indent = account.parentId === null ? '' : '  '.repeat(getIndentLevel(updatedAccounts, account.id));
      console.log(`${indent}- ID: ${account.id}, Name: ${account.name}, Parent: ${account.parentId}, Type: ${account.type}`);
    });
    
  } catch (error) {
    console.error('Error during cleanup:', error);
  } finally {
    await prisma.$disconnect();
  }
}

// Helper function to calculate indent level for display
function getIndentLevel(accounts, accountId) {
  let level = 0;
  let currentAccount = accounts.find(a => a.id === accountId);
  
  while (currentAccount && currentAccount.parentId !== null) {
    level++;
    currentAccount = accounts.find(a => a.id === currentAccount.parentId);
  }
  
  return level;
}

cleanupDuplicateSubaccounts();