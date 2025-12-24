'use client';

import React, { useState } from 'react';

interface Account {
  id: number;
  name: string;
  balance: number;
  parentId?: number;
  currency: string;
  type: string;
  children?: Account[];
  unitCost?: number; // 单位成本（仅资产类科目）
  currentStock?: number; // 当前库存量（仅资产类科目）
}

interface AccountTreeProps {
  accounts: Account[];
  onAccountSelect?: (account: Account) => void;
  baseCurrency: string;
  exchangeRates: Record<string, number>;
  convertCurrency: (amount: number, fromCurrency: string) => number;
}

const AccountTree: React.FC<AccountTreeProps> = ({
  accounts,
  onAccountSelect,
  baseCurrency,
  exchangeRates,
  convertCurrency
}) => {
  // 控制展开/折叠状态
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  // 切换展开/折叠状态
  const toggleExpand = (id: number) => {
    setExpanded(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // 计算账户余额（考虑多币种转换）
  const getFormattedBalance = (account: Account): string => {
    // 确保account.balance是有效的数字
    const safeBalance = Number(account.balance) || 0;
    const convertedAmount = convertCurrency(safeBalance, account.currency);
    // 使用parseFloat和toFixed(2)确保数值格式一致
    return parseFloat(Number(convertedAmount || 0).toString()).toFixed(2);
  };

  // 渲染单个账户
  const renderAccount = (account: Account, level: number = 0) => {
    const isExpanded = expanded[account.id] || false;
    const hasChildren = account.children && account.children.length > 0;
    
    return (
      <div key={account.id} className="mb-1">
        <div 
          className="flex items-center justify-between cursor-pointer hover:bg-gray-100 p-2 rounded transition-colors duration-150"
          onClick={() => hasChildren ? toggleExpand(account.id) : (onAccountSelect?.(account))}
          style={{ marginLeft: `${level * 16}px` }}
        >
          {/* 展开/折叠箭头 */}
          {hasChildren && (
            <span 
              className={`mr-2 text-gray-500 transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}
              style={{ cursor: 'pointer' }}
            >
              ▶
            </span>
          )}
          {!hasChildren && <span className="mr-3">&nbsp;</span>}
          
          {/* 科目名称 - 库存预警 */}
          <span className="flex-1 font-medium text-sm">
            {account.name}
          </span>
          
          {/* 科目余额 */}
          <span className="text-right text-sm font-medium">
            {baseCurrency} {getFormattedBalance(account)}
          </span>
        </div>
        
        {/* 子科目 */}
        {isExpanded && hasChildren && (
          <div className="mt-1">
            {account.children?.map(child => renderAccount(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-lg shadow-sm">
      {/* 渲染所有根科目 */}
      {accounts.map(account => renderAccount(account))}
    </div>
  );
};

export default AccountTree;
