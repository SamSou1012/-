import axios from 'axios';

interface Account {
  id: number;
  name: string;
  type: string;
  code?: string;
  description?: string;
  balance: number;
  parentId?: number;
  children?: Account[];
}

export const fetchAccounts = async (): Promise<Account[]> => {
  try {
    const response = await axios.get('http://localhost:3001/accounts');
    return response.data;
  } catch (error) {
    console.error('Failed to fetch accounts:', error);
    return [];
  }
};

// 递归计算账户余额，父账户余额等于所有子账户余额之和
const calculateAccountBalances = (account: Account): number => {
  // 如果没有子账户，直接返回自身余额
  if (!account.children || account.children.length === 0) {
    return Number(account.balance);
  }
  
  // 计算所有子账户余额之和
  let totalBalance = Number(account.balance);
  account.children.forEach(child => {
    totalBalance += calculateAccountBalances(child);
  });
  
  // 更新当前账户的余额
  account.balance = totalBalance;
  return totalBalance;
};

// 将扁平数组转换为树形结构
export const buildAccountTree = (accounts: Account[]): Account[] => {
  const accountMap: Record<number, Account> = {};
  const rootAccounts: Account[] = [];

  // 首先将所有账户放入映射表
  accounts.forEach(account => {
    accountMap[account.id] = { ...account, children: [] };
  });

  // 然后构建树形结构
  accounts.forEach(account => {
    const currentAccount = accountMap[account.id];
    if (account.parentId) {
      const parent = accountMap[account.parentId];
      if (parent) {
        parent.children?.push(currentAccount);
      }
    } else {
      rootAccounts.push(currentAccount);
    }
  });

  // 递归计算每个根账户及其子账户的余额
  rootAccounts.forEach(account => {
    calculateAccountBalances(account);
  });

  return rootAccounts;
};