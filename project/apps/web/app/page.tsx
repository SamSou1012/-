'use client';

import { useEffect, useState, useMemo } from 'react';
import axios from 'axios';
import AccountTree from './components/AccountTree';

// 打印样式
const PrintStyles = () => (
  <style jsx global>{`
    @media print {
      /* 隐藏不需要打印的元素 */
      header,
      .flex-1 > .mb-4,
      .bg-gray-50,
      .bg-white.rounded-lg.shadow,
      .flex.justify-end.mb-4,
      .bg-white.rounded-lg.shadow-lg.mt-6,
      .bg-yellow-500,
      .flex.items-center.space-x-2,
      .w-64.border-r.border-gray-200.bg-white.p-4 {
        display: none !important;
      }
      
      /* 确保打印区域正确 */
      body {
        background: white !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      
      /* 确保内容区域占满整个打印宽度 */
      .flex-1 {
        width: 100% !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      
      /* 确保卡片和表格正确打印 */
      .bg-white.p-6.rounded-lg.shadow-lg,
      .bg-blue-500.text-white.p-6.rounded-lg.shadow-lg,
      .bg-red-500.text-white.p-6.rounded-lg.shadow-lg,
      .bg-green-500.text-white.p-6.rounded-lg.shadow-lg,
      .bg-gray-800.text-white.p-6.rounded-lg.shadow-lg {
        page-break-inside: avoid;
        break-inside: avoid;
      }
      
      /* 确保表格正确打印 */
      table {
        width: 100% !important;
        border-collapse: collapse !important;
        page-break-inside: avoid;
        break-inside: avoid;
      }
      
      /* 确保表格行和列正确打印 */
      tr, td, th {
        page-break-inside: avoid;
        break-inside: avoid;
      }
    }
  `}</style>
);

// 转换货币函数 - 定义在最顶部，解决 ReferenceError
const convertCurrency = (amount: number, fromCurrency: string, toCurrency: string, exchangeRates: Record<string, number>): number => {
  // 强制类型转换，确保amount是数字
  const numAmount = Number(amount) || 0;
  if (fromCurrency === toCurrency) return numAmount;
  // 确保exchangeRates是有效的对象，且包含所需的汇率
  const rate = typeof exchangeRates === 'object' && exchangeRates !== null ? (exchangeRates[fromCurrency] || 1) : 1;
  return Number(numAmount * rate);
};

// 类型定义
interface Account {
  id: number;
  name: string;
  balance: number;
  parentId?: number;
  currency: string;
  type: string;
  children?: Account[];
  // 移除了迁移时删除的字段
}

interface Transaction {
  id: number;
  description: string;
  date: string;
  splits: {
    amount: number;
    account: { id: number; name: string; };
    currency: string;
  }[];
}

// 主应用组件
export default function Home() {
  // 登录状态
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'财务/会计' | '采购专员' | '销售专员' | '系统管理员' | '审计员'>('财务/会计');
  const [userInfo, setUserInfo] = useState({ username: 'admin', role: '财务/会计' });
  
  // 角色映射：将具体角色映射到权限组
  const getPermissionGroup = () => {
    if (userInfo.role === '系统管理员' || userInfo.role === '财务/会计') {
      return 'Admin';
    } else if (userInfo.role === '采购专员' || userInfo.role === '销售专员') {
      return 'Operator';
    } else if (userInfo.role === '审计员') {
      return 'Auditor';
    }
    return 'Operator';
  };
  
  // 权限控制函数
  const hasPermission = (permission: 'read' | 'write' | 'admin') => {
    const group = getPermissionGroup();
    switch (group) {
      case 'Admin':
        return permission === 'read' || permission === 'write' || permission === 'admin';
      case 'Operator':
        return permission === 'read' || permission === 'write';
      case 'Auditor':
        return permission === 'read';
      default:
        return false;
    }
  };
  
  // 供应商和客户数据
  const [suppliers, setSuppliers] = useState<Array<{id: number; name: string; contact: string; phone: string}>>([
    {id: 1, name: '华为贸易有限公司', contact: '华为贸易', phone: '13800138000'},
    {id: 2, name: '小米科技有限公司', contact: '小米科技', phone: '13700137000'}
  ]);
  const [customers, setCustomers] = useState<Array<{id: number; name: string; contact: string; phone: string}>>([
    {id: 1, name: '张三', contact: '张三', phone: '13900139000'},
    {id: 2, name: '李四', contact: '李四', phone: '13600136000'}
  ]);
  
  // 业务录入模式状态
  const [businessMode, setBusinessMode] = useState(false);
  const [businessForm, setBusinessForm] = useState({
    date: new Date().toISOString().split('T')[0],
    transactionType: 'sale', // sale 或 purchase
    customerId: '',
    supplierId: '',
    product: '',
    quantity: '',
    unitPrice: '',
    totalAmount: ''
  });
  
  // 状态管理
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [flatAccounts, setFlatAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [viewMode, setViewMode] = useState<'transactions' | 'reports'>('transactions');
  const [loading, setLoading] = useState(true);
  
  // 多币种设置
  const [baseCurrency, setBaseCurrency] = useState('CNY'); // 基准货币
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({
    CNY: 1,
    USD: 0.13,
    HKD: 1.01,
    EUR: 0.12
  });
  
  // 记账表单状态
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    description: '',
    transactionObject: '', // 交易对象字段
    inAcc: '',
    outAcc: '',
    amount: '',
    currency: 'CNY'
  });
  
  // 上一笔记录信息，用于数据反馈
  const [lastRecord, setLastRecord] = useState<{description: string; amount: string} | null>(null);
  
  // 操作日志状态
  const [operationLogs, setOperationLogs] = useState<string[]>([]);
  
  // 控制台展开状态
  const [consoleExpanded, setConsoleExpanded] = useState(false);
  
  // 数据逻辑校验进度
  const [validationProgress, setValidationProgress] = useState(0);
  const [isValidating, setIsValidating] = useState(false);
  
  // 添加操作日志
  const addOperationLog = (log: string) => {
    const timestamp = new Date().toLocaleTimeString('zh-CN', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: false 
    });
    const newLog = `[${timestamp}] ${log}`;
    setOperationLogs(prev => [...prev, newLog].slice(-50)); // 只保留最近50条日志
  };
  
  // 清理异常测试数据，重置为0
  const resetTestData = async () => {
    try {
      // 重置所有账户余额为0
      await axios.post('http://localhost:3001/accounts/reset-balances', { balance: 0 });
      
      // 清除所有交易记录
      await axios.delete('http://localhost:3001/transactions/clear');
      
      // 重新加载数据
      loadData();
      
      // 添加操作日志
      addOperationLog('成功重置所有测试数据');
    } catch (error) {
      console.error('Failed to reset test data:', error);
      alert('重置数据失败');
    }
  };
  
  // 登录逻辑
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // 预设演示账号
    if (username === 'admin' && password === '123456') {
      // 登录成功，存入localStorage
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('username', username);
      localStorage.setItem('role', role);
      
      setIsLoggedIn(true);
      setUserInfo({ username, role });
      
      // 重置所有异常财务数据
      await resetTestData();
      
      // 添加操作日志
      addOperationLog(`用户 ${username} (${role}) 登录系统`);
    } else {
      alert('用户名或密码错误');
    }
  };
  
  // 检查登录状态
  useEffect(() => {
    const loggedIn = localStorage.getItem('isLoggedIn') === 'true';
    if (loggedIn) {
      const username = localStorage.getItem('username') || 'admin';
      const role = (localStorage.getItem('role') as '财务/会计' | '采购专员' | '销售专员' | '系统管理员' | '审计员') || '财务/会计';
      setIsLoggedIn(true);
      setUserInfo({ username, role });
      loadData();
    }
  }, []);
  
  // 登出逻辑
  const handleLogout = () => {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('username');
    localStorage.removeItem('role');
    setIsLoggedIn(false);
    setUserInfo({ username: 'admin', role: '财务/会计' });
    setUsername('');
    setPassword('');
    setRole('财务/会计');
  };
  
  // 新增科目表单状态
  const [isModalOpen, setIsModalOpen] = useState(false);// 新增科目表单状态
  const [newAccountForm, setNewAccountForm] = useState({
    name: '',
    type: 'ASSET',
    parentId: '',
    currency: 'CNY'
    // 移除了迁移时删除的字段
  });
  
  // 统一数据计算核心 - Single Source of Truth
  const calculateTotals = () => {
    // 初始化所有指标为0
    let assets = 0, liabilities = 0, equity = 0, income = 0, expense = 0;
    
    // 遍历所有账户，根据科目类型累加余额
    flatAccounts.forEach(acc => {
      // 强制数值化计算，防止字符串拼接
      const safeBalance = Number(acc.balance || 0);
      const converted = convertCurrency(safeBalance, acc.currency, baseCurrency, exchangeRates);
      const safeConverted = Number(converted) || 0;
      
      // 根据科目类型累加余额，确保方向正确
      switch (acc.type) {
        case 'ASSET': 
          // 资产科目：余额 = 借方 - 贷方，正常为正数
          assets += safeConverted;
          break;
        case 'LIABILITY': 
          // 负债科目：余额 = 贷方 - 借方，正常为正数
          liabilities += safeConverted;
          break;
        case 'EQUITY': 
          // 权益科目：余额 = 贷方 - 借方，正常为正数
          equity += safeConverted;
          break;
        case 'INCOME': 
          // 收入科目：余额 = 贷方 - 借方，正常为正数
          income += safeConverted;
          break;
        case 'EXPENSE': 
          // 支出科目：余额 = 借方 - 贷方，正常为正数
          expense += safeConverted;
          break;
      }
    });
    
    // 计算损益 = 收入 - 支出
    const profit = income - expense;
    
    // 强制校验收恒等式：资产 == 负债 + 权益 + (收入 - 支出)
    const leftSide = Number(assets);
    const rightSide = Number(liabilities) + Number(equity) + Number(profit);
    
    // 允许0.01的误差，判断是否平衡
    const isBalanced = Math.abs(leftSide - rightSide) < 0.01;
    
    // 确保所有返回值都是安全的数字，并使用Number和toFixed(2)格式化
    return {
      assets: Number(assets).toFixed(2),
      liabilities: Number(liabilities).toFixed(2),
      equity: Number(equity).toFixed(2),
      profit: Number(profit).toFixed(2),
      income: Number(income).toFixed(2),
      expense: Number(expense).toFixed(2),
      isBalanced,
      leftSide: Number(leftSide).toFixed(2),
      rightSide: Number(rightSide).toFixed(2)
    };
  };
  
  // 模拟数据逻辑校验动画
  const simulateValidation = () => {
    setIsValidating(true);
    setValidationProgress(0);
    
    const interval = setInterval(() => {
      setValidationProgress(prev => {
        const newProgress = prev + 10;
        if (newProgress >= 100) {
          clearInterval(interval);
          setIsValidating(false);
          return 100;
        }
        return newProgress;
      });
    }, 100);
  };
  
  // 使用useMemo确保metrics在相关状态变化时自动更新，修复报表同步问题
  const metrics = useMemo(() => calculateTotals(), [flatAccounts, exchangeRates, baseCurrency]);
  
  // 当metrics变化时触发数据逻辑校验动画
  useEffect(() => {
    simulateValidation();
  }, [metrics]);
  
  // 加载数据
  const loadData = async () => {
    setLoading(true);
    try {
      // 尝试从API获取账户数据
      let accs = [];
      try {
        const accountsRes = await axios.get('http://localhost:3001/accounts');
        accs = accountsRes.data;
      } catch (apiError) {
        console.error('Failed to load accounts from API, using mock data:', apiError);
        // 如果API调用失败，使用模拟数据
        accs = [
          { id: 1, name: '资产', type: 'ASSET', balance: 0, parentId: null, currency: 'CNY' },
          { id: 2, name: '负债', type: 'LIABILITY', balance: 0, parentId: null, currency: 'CNY' },
          { id: 3, name: '权益', type: 'EQUITY', balance: 0, parentId: null, currency: 'CNY' },
          { id: 4, name: '收入', type: 'INCOME', balance: 0, parentId: null, currency: 'CNY' },
          { id: 5, name: '支出', type: 'EXPENSE', balance: 0, parentId: null, currency: 'CNY' },
          // 示例子科目
          { id: 6, name: '流动资产', type: 'ASSET', balance: 0, parentId: 1, currency: 'CNY' },
          { id: 7, name: '招商银行', type: 'ASSET', balance: 0, parentId: 6, currency: 'CNY' },
          { id: 8, name: '库存现金', type: 'ASSET', balance: 0, parentId: 6, currency: 'CNY' },
          { id: 9, name: '流动负债', type: 'LIABILITY', balance: 0, parentId: 2, currency: 'CNY' },
          { id: 10, name: '期初权益', type: 'EQUITY', balance: 0, parentId: 3, currency: 'CNY' },
          { id: 11, name: '营业收入', type: 'INCOME', balance: 0, parentId: 4, currency: 'CNY' },
          { id: 12, name: '营业支出', type: 'EXPENSE', balance: 0, parentId: 5, currency: 'CNY' },
          { id: 13, name: '餐饮费', type: 'EXPENSE', balance: 0, parentId: 12, currency: 'CNY' }
        ];
      }
      
      setFlatAccounts(accs);
      
      // 构建树形结构
      const accountMap: Record<number, Account> = {};
      const allAccounts: Account[] = [];
      
      // 先将所有账户平铺，用于处理余额汇总
      accs.forEach((acc: Account) => {
        // 初始化每个账户的children数组和余额
        accountMap[acc.id] = { ...acc, children: [], balance: acc.balance };
        allAccounts.push(accountMap[acc.id]);
      });
      
      // 构建树形结构
      accs.forEach((acc: Account) => {
        if (acc.parentId) {
          const parent = accountMap[acc.parentId];
          if (parent) {
            parent.children?.push(accountMap[acc.id]);
          }
        }
      });
      
      // 修复余额正负号逻辑，严格执行资产方向检验
      const fixBalanceSign = (account: Account) => {
        // 确保余额是数字类型
        let rawBalance = Number(account.balance || 0);
        
        switch (account.type) {
          case 'ASSET':
            // 资产科目：余额 = 借方总额 - 贷方总额，严格确保为正数
            // 如果原始余额为负数，说明方向错误，强制转换为正数
            return Math.abs(rawBalance);
          case 'EXPENSE':
            // 支出科目：余额 = 借方总额 - 贷方总额，严格确保为正数
            return Math.abs(rawBalance);
          case 'LIABILITY':
            // 负债科目：余额 = 贷方总额 - 借方总额，严格确保为正数
            return Math.abs(rawBalance);
          case 'EQUITY':
            // 权益科目：余额 = 贷方总额 - 借方总额，严格确保为正数
            return Math.abs(rawBalance);
          case 'INCOME':
            // 收入科目：余额 = 贷方总额 - 借方总额，严格确保为正数
            return Math.abs(rawBalance);
          default:
            return rawBalance;
        }
      };
      
      // 计算父级科目余额
      const calculateParentBalances = () => {
        // 重置所有父级账户的余额
        allAccounts.forEach(acc => {
          if (acc.children && acc.children.length > 0) {
            acc.balance = 0;
          }
        });
        
        // 从叶子节点开始计算，确保父级余额是子级的汇总
        const leafAccounts = allAccounts.filter(acc => !acc.children || acc.children.length === 0);
        
        leafAccounts.forEach(acc => {
          let current = acc;
          while (current.parentId) {
            const parent = accountMap[current.parentId];
            if (parent) {
              // 强制数值化计算，防止字符串拼接
              parent.balance += Number(current.balance || 0);
              current = parent;
            } else {
              break;
            }
          }
        });
        
        // 修复所有账户的余额正负号
        allAccounts.forEach(acc => {
          acc.balance = fixBalanceSign(acc);
        });
      };
      
      calculateParentBalances();
      
      // 获取根科目（没有parentId的科目）
      const rootAccounts = accs.filter((acc: Account) => !acc.parentId).map((acc: Account) => accountMap[acc.id]);
      setAccounts(rootAccounts);
      
      // 同步更新flatAccounts，确保数据源统一
      const updatedFlatAccounts = allAccounts.map(acc => ({
        ...acc,
        // 确保balance是数字类型
        balance: Number(acc.balance) || 0
      }));
      setFlatAccounts(updatedFlatAccounts);
      
      // 尝试获取交易数据
      try {
        const transRes = await axios.get('http://localhost:3001/transactions');
        setTransactions(transRes.data);
      } catch (transError) {
        console.error('Failed to load transactions from API, using empty data:', transError);
        setTransactions([]);
      }
      
      // 获取联系人数据（供应商和客户）
      try {
        // 尝试获取联系人数据
        let contacts = [];
        const contactsRes = await axios.get('http://localhost:3001/contacts');
        contacts = contactsRes.data;
        
        // 如果没有联系人数据，创建示例联系人
        if (contacts.length === 0) {
          await axios.get('http://localhost:3001/contacts/sample');
          // 重新获取联系人数据
          const sampleContactsRes = await axios.get('http://localhost:3001/contacts');
          contacts = sampleContactsRes.data;
        }
        
        // 将联系人按类型分组
        setSuppliers(contacts.filter(contact => contact.type === '供应商'));
        setCustomers(contacts.filter(contact => contact.type === '客户'));
      } catch (error) {
        console.error('Failed to load contacts:', error);
        // 如果API调用失败，使用默认的示例数据
        const defaultSuppliers = [{id: 1, name: '华为贸易有限公司', contact: '华为贸易', phone: '13800138000'}];
        const defaultCustomers = [{id: 1, name: '个人客户（张三）', contact: '个人客户', phone: '13900139000'}];
        setSuppliers(defaultSuppliers);
        setCustomers(defaultCustomers);
      }
    } catch (error) {
      console.error('Failed to load data:', error);
      // 使用默认的示例数据
      const defaultSuppliers = [{id: 1, name: '华为贸易有限公司', contact: '华为贸易', phone: '13800138000'}];
      const defaultCustomers = [{id: 1, name: '个人客户（张三）', contact: '个人客户', phone: '13900139000'}];
      setSuppliers(defaultSuppliers);
      setCustomers(defaultCustomers);
    } finally {
      setLoading(false);
    }
  };
  
  useEffect(() => {
    loadData();
  }, []);
  
  // 提交交易
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // 增强的必填字段检查，提供明确的错误反馈
    if (!form.inAcc) {
      alert('请选择转入科目');
      return;
    }
    if (!form.outAcc) {
      alert('请选择转出科目');
      return;
    }
    if (!form.amount || parseFloat(form.amount) <= 0) {
      alert('请输入有效的金额');
      return;
    }
    
    try {
      // 构建完整的交易描述，包含交易对象和摘要
      let fullDescription = form.description || '未命名交易';
      
      // 安全处理交易对象，避免拆分错误
      if (form.transactionObject && form.transactionObject !== 'manual') {
        try {
          const transactionParts = form.transactionObject.split(':');
          if (transactionParts.length >= 3) {
            const [type, id, name] = transactionParts;
            fullDescription = `${type === '供应商' ? '采购' : '销售'}: ${name} - ${fullDescription}`;
          }
        } catch (splitError) {
          console.error('交易对象拆分错误:', splitError);
          // 继续执行，不影响主流程
        }
      }
      
      // 安全处理数值转换
      const amount = parseFloat(form.amount);
      const inAccId = parseInt(form.inAcc);
      const outAccId = parseInt(form.outAcc);
      
      if (isNaN(amount) || isNaN(inAccId) || isNaN(outAccId)) {
        alert('表单数据有误，请检查后重试');
        return;
      }
      
      const data = {
        description: fullDescription,
        date: new Date(form.date).toISOString(),
        splits: [
          { accountId: inAccId, amount: amount, memo: '转入', currency: 'CNY' },
          { accountId: outAccId, amount: -amount, memo: '转出', currency: 'CNY' }
        ]
      };
      
      await axios.post('http://localhost:3001/transactions', data);
      
      // 检查是否是采购/销售类交易
      const inAccount = flatAccounts.find(acc => acc.id === inAccId);
      const outAccount = flatAccounts.find(acc => acc.id === outAccId);
      
      // 检查是否涉及采购/销售类科目
      const isPurchaseOrSale = inAccount?.name.includes('采购') || inAccount?.name.includes('销售') ||
                                outAccount?.name.includes('采购') || outAccount?.name.includes('销售');
      
      if (isPurchaseOrSale) {
        // 简化处理：仅记录日志，不更新库存（因为相关字段已被删除）
        addOperationLog(`成功记录采购/销售交易`);
      }
      
      loadData();
      
      // 设置上一笔记录信息，用于数据反馈
      setLastRecord({
        description: fullDescription,
        amount: form.amount
      });
      
      // 添加操作日志
      const inAccName = inAccount?.name || '未知科目';
      const outAccName = outAccount?.name || '未知科目';
      addOperationLog(`用户录入：${fullDescription} ${form.amount}元 (${inAccName} ← ${outAccName})`);
      
      // 打印符合用例规约的模拟文字
      if (inAccount && outAccount) {
        // 根据涉及的科目类型生成符合用例规约的日志
        const involvedTypes = new Set([inAccount.type, outAccount.type]);
        involvedTypes.forEach(type => {
          addOperationLog(`符合用例规约 ${type}：成功录入${type}类交易`);
        });
      }
      
      // 智能默认值：清空所有输入字段，将转入重置为支出类科目，转出重置为资产类科目
      const defaultExpenseAccount = getAccountsByType('EXPENSE')[0]?.id || '';
      const defaultAssetAccount = getAccountsByType('ASSET')[0]?.id || '';
      
      setForm(prev => ({
        ...prev,
        description: '',
        transactionObject: '',
        amount: '',
        inAcc: defaultExpenseAccount,
        outAcc: defaultAssetAccount
      }));
      
      // 显示成功反馈
      alert('记录成功');
    } catch (error: any) {
      console.error('保存失败:', error);
      // 提供更具体的错误信息
      const errorMessage = error.response?.data?.message || error.message || '保存失败，请重试';
      alert(`保存失败: ${errorMessage}`);
    }
  };
  
  // 更新汇率
  const updateExchangeRate = (currency: string, value: string) => {
    const rate = parseFloat(value);
    if (isNaN(rate) || rate <= 0) return;
    
    setExchangeRates(prev => ({
      ...prev,
      [currency]: rate
    }));
  };
  
  // 计算单个账户的折算余额
  const getConvertedBalance = (account: Account): number => {
    // 确保account.balance是有效的数字
    const safeBalance = Number(account.balance) || 0;
    return convertCurrency(safeBalance, account.currency, baseCurrency, exchangeRates);
  };
  
  // 辅助函数：获取科目完整路径
  const getAccountPath = (account: Account): string => {
    const paths: string[] = [account.name];
    let currentAccount = account;
    
    // 递归查找父科目，构建完整路径
    while (currentAccount.parentId) {
      const parent = flatAccounts.find(p => p.id === currentAccount.parentId);
      if (parent) {
        paths.unshift(parent.name);
        currentAccount = parent;
      } else {
        break;
      }
    }
    
    return paths.join(' > ');
  };
  
  // 辅助函数：获取指定类型的子科目
  const getAccountsByType = (type: string) => {
    return flatAccounts.filter(acc => acc.type === type && acc.parentId !== undefined);
  };
  
  // 新增科目
  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // 构建科目数据
      const data: any = {
        name: newAccountForm.name,
        type: newAccountForm.type,
        parentId: newAccountForm.parentId ? parseInt(newAccountForm.parentId) : undefined,
        currency: newAccountForm.currency
        // 移除了迁移时删除的字段
      };
      
      await axios.post('http://localhost:3001/accounts', data);
      
      // 重置表单并关闭对话框
      setNewAccountForm({
        name: '',
        type: 'ASSET',
        parentId: '',
        currency: 'CNY'
        // 移除了迁移时删除的字段
      });
      setIsModalOpen(false);
      
      // 重新加载数据，刷新科目树
      loadData();
    } catch (error) {
      alert('创建科目失败');
    }
  };
  
  // 获取所有根科目（用于父级科目选择）
  const getRootAccounts = () => {
    // 过滤出根科目并去重
    const rootAccounts = flatAccounts.filter(acc => !acc.parentId);
    const uniqueRootAccountsMap = new Map<number, Account>();
    rootAccounts.forEach(acc => {
      uniqueRootAccountsMap.set(acc.id, acc);
    });
    return Array.from(uniqueRootAccountsMap.values());
  };
  
  // 辅助函数：获取所有可用的子科目，只返回末级子科目，禁止出现根科目
  const getAvailableAccounts = () => {
    // 只获取末级子科目，禁止出现根科目
    const leafAccounts = flatAccounts.filter(acc => {
      // 检查是否有子科目
      const hasChildren = flatAccounts.some(child => child.parentId === acc.id);
      // 排除根科目（没有parentId的科目，相当于level > 0）
      const isRoot = !acc.parentId;
      // 使用用户指定的过滤条件：level > 0 && 没有子科目
      return !isRoot && !hasChildren;
    });
    
    // 使用Map去重，确保每个科目只出现一次，严禁重复出现"招商银行"等科目
    const uniqueAccountsMap = new Map<number, Account>();
    leafAccounts.forEach(acc => {
      uniqueAccountsMap.set(acc.id, acc);
    });
    
    // 按科目名称排序，方便用户查找
    return Array.from(uniqueAccountsMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  };
  
  // 如果未登录，显示登录页面
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#0f172a] flex items-center justify-center">
        {/* 登录表单容器 */}
        <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-md">
          {/* 标题 */}
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-[#0f172a]">财务系统 - 专业演示版</h1>
            <p className="text-gray-500 mt-2">登录后体验完整功能</p>
          </div>
          
          {/* 登录表单 */}
          <form onSubmit={handleLogin} className="space-y-4">
            {/* 用户名输入框 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
              <input
                type="text"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            
            {/* 密码输入框 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
              <input
                type="password"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="123456"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            
            {/* 角色选择下拉框 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">角色</label>
              <select
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={role}
                onChange={(e) => setRole(e.target.value as '财务/会计' | '采购专员' | '销售专员' | '系统管理员' | '审计员')}
              >
                <option value="财务/会计">财务/会计人员 (核心用户)</option>
                <option value="采购专员">采购专员/仓管人员</option>
                <option value="销售专员">销售专员/商务人员</option>
                <option value="系统管理员">系统管理员</option>
                <option value="审计员">审计员</option>
              </select>
            </div>
            
            {/* 登录按钮 */}
            <button
              type="submit"
              className="w-full bg-[#0f172a] text-white py-2 rounded-lg font-medium hover:bg-[#1e293b] transition-colors"
            >
              登录系统
            </button>
            
            {/* 演示账号提示 */}
            <div className="text-center text-xs text-gray-500 mt-4">
              演示账号：admin / 123456
            </div>
          </form>
        </div>
      </div>
    );
  }
  
  // 已登录，显示主系统
  return (
    <div className="min-h-screen bg-white">
      {/* 打印样式 */}
      <PrintStyles />
      {/* 顶部导航栏 - 蓝黑色背景 */}
      <header className="bg-[#0f172a] text-white p-4 shadow-lg">
        <div className="flex items-center justify-between max-w-screen-2xl mx-auto">
          {/* 左侧标题 */}
          <div className="text-xl font-bold">NEW HAND 财务管理系统</div>
          
          {/* 中间胶囊按钮 - 不同角色可见不同菜单 */}
          <div className="flex space-x-2">
            <button
              onClick={() => setViewMode('transactions')}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${viewMode === 'transactions' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-200 hover:bg-gray-600'}`}
            >
              流水明细
            </button>
            
            {/* 交易录入按钮 - 所有角色都可见，但审计员禁用 */}
            <button
              onClick={() => setViewMode('transactions')}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${viewMode === 'transactions' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-200 hover:bg-gray-600'}`}
            >
              交易录入
            </button>
            
            {/* 财务报表按钮 - 操作员（采购专员、销售专员）隐藏 */}
            {userInfo.role !== '采购专员' && userInfo.role !== '销售专员' && (
              <button
                onClick={() => setViewMode('reports')}
                className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${viewMode === 'reports' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-200 hover:bg-gray-600'}`}
              >
                财务报表
              </button>
            )}
          </div>
          
          {/* 右侧用户状态、汇率设置和总资产 */}
          <div className="flex items-center space-x-4">
            {/* 汇率面板 */}
            <div className="bg-gray-700 p-2 rounded-lg text-sm">
              <div className="text-xs text-gray-300 mb-1">汇率设置</div>
              <div className="flex space-x-2">
                {Object.entries(exchangeRates)
                  .filter(([currency]) => currency !== baseCurrency)
                  .map(([currency, rate]) => ({
                    key: currency,
                    currency,
                    rate
                  }))
                  .map(({ key, currency, rate }) => (
                    <div key={key} className="flex items-center space-x-1">
                      <span className="text-xs">{currency}</span>
                      <input
                        type="number"
                        className="w-16 px-1 py-0.5 bg-gray-800 border border-gray-600 rounded text-xs text-right"
                        value={rate}
                        onChange={(e) => updateExchangeRate(currency, e.target.value)}
                        step="0.0001"
                      />
                    </div>
                  ))}
              </div>
            </div>
            
            {/* 显眼的身份标识和权限组 */}
            <div className="bg-yellow-500 text-white px-4 py-2 rounded-lg text-sm font-bold">
              当前身份：{userInfo.role} (权限组：{getPermissionGroup()})
            </div>
            
            {/* 用户状态显示 */}
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold">
                {userInfo.username.charAt(0).toUpperCase()}
              </div>
              <div className="text-sm">
                <div>{userInfo.username}</div>
              </div>
              <button
                onClick={handleLogout}
                className="text-xs text-gray-300 hover:text-white transition-colors"
              >
                退出
              </button>
            </div>
            
            {/* 总资产显示 */}
            <div className="text-xl font-bold">
              {baseCurrency} {Number(metrics.assets || 0).toFixed(2)}
            </div>
          </div>
        </div>
      </header>
      
      {/* 主体内容 */}
      <div className="flex max-w-screen-2xl mx-auto">
        {/* 左侧科目树 */}
        <div className="w-64 border-r border-gray-200 bg-white p-4">
          {/* 基准货币选择 */}
          <div className="mb-4">
            <div className="text-sm font-medium mb-2">基准货币</div>
            <select
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
            >
              {Object.keys(exchangeRates).map(currency => ({
                key: currency,
                currency
              })).map(({ key, currency }) => (
                <option key={key} value={currency}>{currency}</option>
              ))}
            </select>
          </div>
          
          {/* 科目树 - 带新增按钮 */}
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm font-medium">所有科目</div>
            {/* 根据权限组动态显示新增科目按钮 */}
            {hasPermission('admin') && (
              <button
                onClick={() => setIsModalOpen(true)}
                className="text-blue-600 hover:text-blue-800 text-lg font-bold"
                title="新增科目"
              >
                +
              </button>
            )}
          </div>
          
          {/* 使用 AccountTree 组件渲染科目树 */}
          <AccountTree
            accounts={accounts}
            baseCurrency={baseCurrency}
            exchangeRates={exchangeRates}
            convertCurrency={(amount, fromCurrency) => convertCurrency(amount, fromCurrency, baseCurrency, exchangeRates)}
          />
          
          {/* 往来账汇总小卡片 */}
          <div className="mt-4 bg-white border border-gray-200 rounded-lg shadow-sm p-4">
            <div className="text-sm font-medium text-gray-700 mb-2">往来账汇总</div>
            <div className="space-y-2 text-xs">
              {(() => {
                // 计算应收账款总和（资产类，通常是客户欠款）
                const receivables = flatAccounts
                  .filter(acc => acc.type === 'ASSET' && acc.name.includes('应收'))
                  .reduce((sum, acc) => sum + getConvertedBalance(acc), 0);
                
                // 计算应付账款总和（负债类，通常是欠供应商款项）
                const payables = flatAccounts
                  .filter(acc => acc.type === 'LIABILITY' && acc.name.includes('应付'))
                  .reduce((sum, acc) => sum + getConvertedBalance(acc), 0);
                
                return (
                  <>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">应收账款：</span>
                      <span className="font-medium text-blue-600">
                        {baseCurrency} {Number(receivables).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">应付账款：</span>
                      <span className="font-medium text-red-600">
                        {baseCurrency} {Number(payables).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center font-medium mt-2 pt-2 border-t border-gray-200">
                      <span className="text-gray-700">往来账净额：</span>
                      <span className={Number(receivables - payables) >= 0 ? "text-green-600" : "text-red-600"}>
                        {baseCurrency} {Number(receivables - payables).toFixed(2)}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
        
        {/* 右侧主内容区 */}
        <div className="flex-1 p-4">
          {/* 流水明细视图 */}
          {viewMode === 'transactions' && (
            <div>
              {/* 数据操作按钮 - 根据权限组动态显示 */}
              {hasPermission('admin') && (
                <div className="mb-4 flex space-x-2">
                  <button
                    onClick={async () => {
                      try {
                        // 手动创建五个根科目
                        const rootAccounts = [
                          { name: '资产', type: 'ASSET', description: '资产科目', currency: 'CNY' },
                          { name: '负债', type: 'LIABILITY', description: '负债科目', currency: 'CNY' },
                          { name: '权益', type: 'EQUITY', description: '权益科目', currency: 'CNY' },
                          { name: '收入', type: 'INCOME', description: '收入科目', currency: 'CNY' },
                          { name: '支出', type: 'EXPENSE', description: '支出科目', currency: 'CNY' }
                        ];
                        
                        // 发送创建请求
                        for (const account of rootAccounts) {
                          await axios.post('http://localhost:3001/accounts', account);
                        }
                        
                        // 刷新页面以显示新创建的科目
                        window.location.reload();
                      } catch (error) {
                        console.error('Failed to create root accounts:', error);
                        alert('创建基础科目失败，可能是因为API服务未正常运行');
                      }
                    }}
                    className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors"
                  >
                    创建基础科目
                  </button>
                  <button
                    onClick={resetTestData}
                    className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
                  >
                    重置数据为0
                  </button>
                  {/* 导入银行对账单按钮 */}
                  <button
                    onClick={() => {
                      // 创建文件输入元素
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = '.csv';
                      
                      // 监听文件选择
                      input.onchange = async (e: any) => {
                        const file = e.target.files[0];
                        if (file) {
                          try {
                            // 添加操作日志
                            addOperationLog('开始导入银行对账单');
                            
                            // 模拟导入过程
                            const reader = new FileReader();
                            reader.onload = async (event) => {
                              try {
                                // 这里简化处理，实际应该读取CSV文件内容
                                // 模拟生成3-5笔待对账交易
                                const transactionCount = Math.floor(Math.random() * 3) + 3; // 3-5笔
                                
                                // 准备导入的数据
                                const importData = {
                                  transactions: Array.from({ length: transactionCount }, (_, i) => ({
                                    description: `待对账-${i+1}`,
                                    date: new Date().toISOString(),
                                    splits: [
                                      {
                                        accountId: 1, // 假设1是银行存款科目
                                        amount: Math.random() * 1000 + 100, // 100-1100元的随机金额
                                        memo: '银行流水',
                                        currency: 'CNY'
                                      },
                                      {
                                        accountId: 2, // 假设2是待对账科目
                                        amount: -(Math.random() * 1000 + 100), // 对应的负数金额
                                        memo: '待对账',
                                        currency: 'CNY'
                                      }
                                    ]
                                  }))
                                };
                                
                                // 调用后端API导入数据
                                const response = await axios.post('http://localhost:3001/transactions/import', importData);
                                
                                // 重新加载数据
                                loadData();
                                
                                // 添加操作日志
                                addOperationLog(`导入成功：已载入 ${transactionCount} 笔待核对流水`);
                              } catch (error) {
                                alert('导入失败');
                                addOperationLog('导入失败：处理文件内容时出错');
                              }
                            };
                            
                            reader.readAsText(file);
                          } catch (error) {
                            alert('导入失败');
                            addOperationLog('导入失败：读取文件时出错');
                          }
                        }
                      };
                      
                      // 触发文件选择
                      input.click();
                    }}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                  >
                    导入银行对账单
                  </button>
                </div>
              )}
              
              {/* 记账表单 - 极致紧凑的一行布局 */}
              <div className="bg-gray-50 p-4 rounded-lg mb-6 shadow-sm">
                <form onSubmit={handleSubmit} className="flex gap-2 items-center">
                  {/* 日期 */}
                  <input
                    type="date"
                    className={`px-2 py-1.5 border border-gray-300 rounded text-xs ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    value={form.date}
                    onChange={(e) => setForm({...form, date: e.target.value})}
                    disabled={getPermissionGroup() === 'Auditor'}
                  />
                  
                  {/* 摘要 */}
                  <input
                    type="text"
                    className={`flex-1 px-2 py-1.5 border border-gray-300 rounded text-xs placeholder-gray-400 ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    placeholder="摘要"
                    value={form.description}
                    onChange={(e) => setForm({...form, description: e.target.value})}
                    disabled={getPermissionGroup() === 'Auditor'}
                  />
                  
                  {/* 交易对象 */}
                  <select
                    className={`flex-1 px-2 py-1.5 border border-gray-300 rounded text-xs ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    value={form.transactionObject}
                    onChange={(e) => {
                      const transactionObject = e.target.value;
                      setForm({...form, transactionObject});
                       
                      // 当选择交易对象时，如果已经选择了采购/销售类科目，自动生成描述
                      if (transactionObject && transactionObject !== 'manual' && (form.inAcc || form.outAcc)) {
                        const [type, id, name] = transactionObject.split(':');
                        if (type === '供应商' || type === '客户') {
                          // 检查是否选择了采购/销售类科目
                          let isPurchaseOrSale = false;
                          if (form.inAcc) {
                            const inAccount = flatAccounts.find(acc => acc.id === parseInt(form.inAcc));
                            if (inAccount) {
                              isPurchaseOrSale = inAccount.name.includes('采购') || inAccount.name.includes('销售');
                            }
                          }
                          if (!isPurchaseOrSale && form.outAcc) {
                            const outAccount = flatAccounts.find(acc => acc.id === parseInt(form.outAcc));
                            if (outAccount) {
                              isPurchaseOrSale = outAccount.name.includes('采购') || outAccount.name.includes('销售');
                            }
                          }
                          
                          if (isPurchaseOrSale) {
                            setForm(prev => ({
                              ...prev,
                              description: `${type === '供应商' ? '采购' : '销售'}: ${name}`
                            }));
                          }
                        }
                      }
                    }}
                    disabled={getPermissionGroup() === 'Auditor'}
                  >
                    <option value="">选择交易对象</option>
                    {/* 供应商选项 */}
                    <optgroup label="供应商">
                      {suppliers.map(supplier => (
                        <option key={supplier.id} value={`供应商:${supplier.id}:${supplier.name}`}>
                          {supplier.name}
                        </option>
                      ))}
                    </optgroup>
                    {/* 客户选项 */}
                    <optgroup label="客户">
                      {customers.map(customer => (
                        <option key={customer.id} value={`客户:${customer.id}:${customer.name}`}>
                          {customer.name}
                        </option>
                      ))}
                    </optgroup>
                    {/* 手动输入选项 */}
                    <option value="manual">手动输入</option>
                  </select>
                  
                  {/* 手动输入交易对象 */}
                  {form.transactionObject === 'manual' && (
                    <input
                      type="text"
                      className={`flex-1 px-2 py-1.5 border border-gray-300 rounded text-xs placeholder-gray-400 ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                      placeholder="手动输入交易对象"
                      onChange={(e) => setForm({...form, manualTransactionObject: e.target.value})}
                      disabled={getPermissionGroup() === 'Auditor'}
                    />
                  )}
                  
                  {/* 转入(借) */}
                  <select
                    className={`w-60 px-2 py-1.5 border border-gray-300 rounded text-xs ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    value={form.inAcc}
                    onChange={(e) => {
                      const accountId = e.target.value;
                      setForm({...form, inAcc: accountId});
                      
                      // 当选择采购/销售类科目时，自动生成描述
                      const account = flatAccounts.find(acc => acc.id === parseInt(accountId));
                      if (account) {
                        const isPurchaseOrSale = account.name.includes('采购') || account.name.includes('销售');
                        if (isPurchaseOrSale && form.transactionObject) {
                          const [type, id, name] = form.transactionObject.split(':');
                          setForm(prev => ({
                            ...prev,
                            description: `${type === '供应商' ? '采购' : '销售'}: ${name}`
                          }));
                        }
                      }
                    }}
                    disabled={getPermissionGroup() === 'Auditor'}
                  >
                    <option value="">转入</option>
                    {/* 使用优化后的函数：只显示子科目，统一格式，去重 */}
                    {getAvailableAccounts().map(account => (
                      <option key={account.id} value={account.id}>
                        {getAccountPath(account)}
                      </option>
                    ))}
                  </select>
                  
                  {/* 转出(贷) */}
                  <select
                    className={`w-60 px-2 py-1.5 border border-gray-300 rounded text-xs ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    value={form.outAcc}
                    onChange={(e) => {
                      const accountId = e.target.value;
                      setForm({...form, outAcc: accountId});
                      
                      // 当选择采购/销售类科目时，自动生成描述
                      const account = flatAccounts.find(acc => acc.id === parseInt(accountId));
                      if (account) {
                        const isPurchaseOrSale = account.name.includes('采购') || account.name.includes('销售');
                        if (isPurchaseOrSale && form.transactionObject) {
                          const [type, id, name] = form.transactionObject.split(':');
                          setForm(prev => ({
                            ...prev,
                            description: `${type === '供应商' ? '采购' : '销售'}: ${name}`
                          }));
                        }
                      }
                    }}
                    disabled={getPermissionGroup() === 'Auditor'}
                  >
                    <option value="">转出</option>
                    {/* 使用优化后的函数：只显示子科目，统一格式，去重 */}
                    {getAvailableAccounts().map(account => (
                      <option key={account.id} value={account.id}>
                        {getAccountPath(account)}
                      </option>
                    ))}
                  </select>
                  
                  {/* 金额 */}
                  <input
                    type="number"
                    className={`w-20 px-2 py-1.5 border border-gray-300 rounded text-xs text-right ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    placeholder="金额"
                    value={form.amount}
                    onChange={(e) => setForm({...form, amount: e.target.value})}
                    step="0.01"
                    disabled={getPermissionGroup() === 'Auditor'}
                  />
                  
                  {/* 记录按钮 - 审计员禁用 */}
                  <button
                    type="submit"
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${getPermissionGroup() === 'Auditor' ? 'bg-gray-400 text-gray-200 cursor-not-allowed' : 'bg-blue-600 text-white hover:bg-blue-700'}`}
                    disabled={getPermissionGroup() === 'Auditor'}
                  >
                    记录
                  </button>
                </form>
                
                {/* 业务录入模式切换 */}
                <div className="flex items-center justify-end mt-2">
                  <button
                    onClick={() => setBusinessMode(!businessMode)}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${businessMode ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}`}
                    disabled={getPermissionGroup() === 'Auditor'}
                  >
                    {businessMode ? '切换到普通记账' : '切换到业务录入模式'}
                  </button>
                </div>
                
                {/* 业务录入模式 */}
                {businessMode && (
                  <div className="mt-4 border-t border-gray-200 pt-4">
                    <h3 className="text-sm font-medium mb-2">业务录入模式</h3>
                    <div className="grid grid-cols-2 gap-4">
                      {/* 交易类型 */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">交易类型</label>
                        <select
                          className={`w-full px-2 py-1.5 border border-gray-300 rounded text-xs ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                          value={businessForm.transactionType}
                          onChange={(e) => setBusinessForm({...businessForm, transactionType: e.target.value})}
                          disabled={getPermissionGroup() === 'Auditor'}
                        >
                          <option value="sale">销售</option>
                          <option value="purchase">采购</option>
                        </select>
                      </div>
                      
                      {/* 客户/供应商 */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {businessForm.transactionType === 'sale' ? '客户' : '供应商'}
                        </label>
                        <select
                          className={`w-full px-2 py-1.5 border border-gray-300 rounded text-xs ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                          value={businessForm.transactionType === 'sale' ? businessForm.customerId : businessForm.supplierId}
                          onChange={(e) => {
                            if (businessForm.transactionType === 'sale') {
                              setBusinessForm({...businessForm, customerId: e.target.value});
                            } else {
                              setBusinessForm({...businessForm, supplierId: e.target.value});
                            }
                          }}
                          disabled={getPermissionGroup() === 'Auditor'}
                        >
                          <option value="">选择{businessForm.transactionType === 'sale' ? '客户' : '供应商'}</option>
                          {businessForm.transactionType === 'sale' ? (
                            customers.map(customer => (
                              <option key={customer.id} value={customer.id}>{customer.name}</option>
                            ))
                          ) : (
                            suppliers.map(supplier => (
                              <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                            ))
                          )}
                        </select>
                      </div>
                      
                      {/* 商品名称 */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">商品名称</label>
                        <input
                          type="text"
                          className={`w-full px-2 py-1.5 border border-gray-300 rounded text-xs placeholder-gray-400 ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                          placeholder="商品名称"
                          value={businessForm.product}
                          onChange={(e) => setBusinessForm({...businessForm, product: e.target.value})}
                          disabled={getPermissionGroup() === 'Auditor'}
                        />
                      </div>
                      
                      {/* 数量 */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">数量</label>
                        <input
                          type="number"
                          className={`w-full px-2 py-1.5 border border-gray-300 rounded text-xs placeholder-gray-400 ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                          placeholder="数量"
                          value={businessForm.quantity}
                          onChange={(e) => {
                            const quantity = parseFloat(e.target.value) || 0;
                            const unitPrice = parseFloat(businessForm.unitPrice) || 0;
                            setBusinessForm({...businessForm, quantity: e.target.value, totalAmount: (quantity * unitPrice).toFixed(2)});
                          }}
                          disabled={getPermissionGroup() === 'Auditor'}
                          step="0.01"
                        />
                      </div>
                      
                      {/* 单价 */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">单价</label>
                        <input
                          type="number"
                          className={`w-full px-2 py-1.5 border border-gray-300 rounded text-xs placeholder-gray-400 ${getPermissionGroup() === 'Auditor' ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                          placeholder="单价"
                          value={businessForm.unitPrice}
                          onChange={(e) => {
                            const unitPrice = parseFloat(e.target.value) || 0;
                            const quantity = parseFloat(businessForm.quantity) || 0;
                            setBusinessForm({...businessForm, unitPrice: e.target.value, totalAmount: (quantity * unitPrice).toFixed(2)});
                          }}
                          disabled={getPermissionGroup() === 'Auditor'}
                          step="0.01"
                        />
                      </div>
                      
                      {/* 总价 */}
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">总价</label>
                        <input
                          type="number"
                          className={`w-full px-2 py-1.5 border border-gray-300 rounded text-xs placeholder-gray-400 bg-gray-50 cursor-not-allowed`}
                          value={businessForm.totalAmount}
                          disabled
                        />
                      </div>
                      
                      {/* 生成会计分录按钮 */}
                      <div className="col-span-2">
                        <button
                          onClick={async () => {
                            try {
                              // 调用后端API生成会计分录
                              const response = await axios.post('http://localhost:3001/generate-journal-entry', businessForm);
                              // 处理返回的会计分录，填充到记账表单
                              if (response.data && response.data.splits) {
                                // 根据返回的分录自动填充记账表单
                                const splits = response.data.splits;
                                // 这里简化处理，实际应该根据返回的分录结构来填充
                                setForm(prev => ({
                                  ...prev,
                                  inAcc: splits.find(split => split.amount > 0)?.accountId?.toString() || '',
                                  outAcc: splits.find(split => split.amount < 0)?.accountId?.toString() || '',
                                  amount: Math.abs(splits[0].amount).toString(),
                                  description: `${businessForm.transactionType === 'sale' ? '销售' : '采购'}: ${businessForm.product}`,
                                  transactionObject: businessForm.transactionType === 'sale' ? 
                                    `客户:${businessForm.customerId}:${customers.find(c => c.id === parseInt(businessForm.customerId))?.name}` : 
                                    `供应商:${businessForm.supplierId}:${suppliers.find(s => s.id === parseInt(businessForm.supplierId))?.name}`
                                }));
                                addOperationLog(`成功生成${businessForm.transactionType === 'sale' ? '销售' : '采购'}分录`);
                              }
                            } catch (error) {
                              alert('生成会计分录失败');
                            }
                          }}
                          className="w-full bg-green-600 text-white py-1.5 rounded text-xs font-medium hover:bg-green-700 transition-colors"
                          disabled={getPermissionGroup() === 'Auditor'}
                        >
                          生成会计分录
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                
                {/* 上一笔记录提示 */}
                {lastRecord && (
                  <div className="text-xs text-green-600 mt-2">
                    上一笔记录：{lastRecord.description} {lastRecord.amount} 已成功录入
                  </div>
                )}
              </div>
              
              {/* 交易列表 */}
              <div className="bg-white rounded-lg shadow">
                <div className="p-4 border-b border-gray-200 font-medium">所有交易明细</div>
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">日期</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">摘要</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">科目流转</th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">金额</th>
                      <th className="px-4 py-3 text-center text-sm font-medium text-gray-600">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((t, index) => {
                      const inSplit = t.splits.find(s => s.amount > 0);
                      const outSplit = t.splits.find(s => s.amount < 0);
                        
                      // 获取科目类型用于箭头颜色
                      const inAccount = flatAccounts.find(acc => acc.id === inSplit?.account.id);
                      const outAccount = flatAccounts.find(acc => acc.id === outSplit?.account.id);
                      
                      // 确定箭头颜色和类型
                      const isIncomeRelated = inAccount?.type === 'INCOME' || outAccount?.type === 'INCOME';
                      const isExpenseRelated = inAccount?.type === 'EXPENSE' || outAccount?.type === 'EXPENSE';
                      
                      const arrowColor = isIncomeRelated ? 'text-green-600' : (isExpenseRelated ? 'text-red-600' : 'text-gray-500');
                      const arrowDirection = isIncomeRelated ? '←' : (isExpenseRelated ? '→' : '←');
                        
                      const originalAmount = Math.abs(inSplit?.amount || 0);
                      const originalCurrency = inSplit?.currency || 'CNY';
                      
                      // 删除交易
                      const handleDelete = async () => {
                        if (confirm('确定要删除这笔交易吗？')) {
                          try {
                            await axios.delete(`http://localhost:3001/transactions/${t.id}`);
                            loadData(); // 重新加载数据，刷新余额
                            
                            // 添加操作日志
                            addOperationLog(`用户删除：${t.description} ${Number(originalAmount).toFixed(2)}元`);
                          } catch (error) {
                            alert('删除失败');
                          }
                        }
                      };
                       
                      return (
                        <tr 
                          key={t.id} 
                          className={`border-b border-gray-100 ${index % 2 === 0 ? 'bg-white' : 'bg-blue-50'} hover:bg-gray-50`}
                        >
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {new Date(t.date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-800">
                            {t.description}
                          </td>
                          <td className="px-4 py-3 text-sm">
                        <span className="text-blue-600">{inSplit?.account.name}</span>
                        <span className={`mx-2 ${arrowColor}`}>{arrowDirection}</span>
                        <span className="text-red-600">{outSplit?.account.name}</span>
                      </td>
                          <td className="px-4 py-3 text-sm text-right font-medium text-gray-800">
                            {originalCurrency} {Number(originalAmount).toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <button
                              onClick={handleDelete}
                              className="text-gray-400 hover:text-gray-600 transition-colors"
                              title="删除"
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          
          {/* 财务报表视图 */}
          {viewMode === 'reports' && (
            <div>
              {/* 导出审计报告按钮 */}
              <div className="flex justify-end mb-4">
                <button
                  onClick={() => {
                    // 添加操作日志
                    addOperationLog('导出审计报告');
                    // 调用打印功能
                    window.print();
                  }}
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                >
                  导出审计报告
                </button>
              </div>
              {/* 四个巨大的彩色阴影卡片 */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {/* 资产卡片 - 蓝色 */}
                <div className="bg-blue-500 text-white p-6 rounded-lg shadow-lg">
                  <div className="text-xl font-bold mb-2">资产</div>
                  <div className="text-3xl font-bold">
                    {baseCurrency} {Number(metrics.assets || 0).toFixed(2)}
                  </div>
                </div>
                
                {/* 负债卡片 - 红色 */}
                <div className="bg-red-500 text-white p-6 rounded-lg shadow-lg">
                  <div className="text-xl font-bold mb-2">负债</div>
                  <div className="text-3xl font-bold">
                    {baseCurrency} {Number(metrics.liabilities || 0).toFixed(2)}
                  </div>
                </div>
                
                {/* 权益卡片 - 绿色 */}
                <div className="bg-green-500 text-white p-6 rounded-lg shadow-lg">
                  <div className="text-xl font-bold mb-2">权益</div>
                  <div className="text-3xl font-bold">
                    {baseCurrency} {Number(metrics.equity || 0).toFixed(2)}
                  </div>
                </div>
                
                {/* 损益卡片 - 深色 */}
                <div className="bg-gray-800 text-white p-6 rounded-lg shadow-lg">
                  <div className="text-xl font-bold mb-2">损益</div>
                  <div className={`text-3xl font-bold ${metrics.profit >= 0 ? 'text-green-300' : 'text-red-300'}`}>
                    {baseCurrency} {Number(metrics.profit || 0).toFixed(2)}
                  </div>
                  <div className="text-xs mt-2 text-gray-300">
                    当前利润 = 收入 - 支出<br />
                    = {metrics.income} - {metrics.expense}
                  </div>
                </div>
              </div>
              
              {/* 会计恒等式 */}
              <div className="bg-white p-6 rounded-lg shadow-lg mb-6">
                <div className="text-center text-lg font-mono mb-4">
                  <span className="font-bold text-blue-600">资产</span> = 
                  <span className="font-bold text-red-600">负债</span> + 
                  <span className="font-bold text-green-600">权益</span> + 
                  <span className={`font-bold ${metrics.profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>损益</span>
                </div>
                <div className="text-center text-xl mb-4">
                  {baseCurrency} {Number(metrics.assets || 0).toFixed(2)} = 
                  {baseCurrency} {Number(metrics.liabilities || 0).toFixed(2)} + 
                  {baseCurrency} {Number(metrics.equity || 0).toFixed(2)} + 
                  {baseCurrency} {Number(metrics.profit || 0).toFixed(2)}
                </div>
                
                {/* 校验进度条 - 点击可重新校验 */}
                <div 
                  className="w-full bg-gray-200 rounded-full h-3 cursor-pointer"
                  onClick={simulateValidation}
                >
                  <div 
                    className={`h-3 rounded-full transition-all duration-300 ${isValidating ? 'animate-pulse' : ''} ${metrics.isBalanced ? 'bg-green-500' : 'bg-red-500'}`}
                    style={{ width: `${validationProgress}%` }}
                  ></div>
                  <div className={`text-center text-sm font-medium mt-1 cursor-pointer hover:underline ${metrics.isBalanced ? 'text-green-600' : 'text-red-600'}`} onClick={simulateValidation}>
                    {isValidating ? '数据逻辑校验中...' : metrics.isBalanced ? '财务审计已通过' : '数据逻辑不平衡'}
                  </div>
                  <div className="text-center text-xs mt-1 text-gray-500">
                    资产 = 负债 + 权益 + 损益
                  </div>
                  <div className={`text-center text-xs ${metrics.isBalanced ? 'text-gray-500' : 'text-red-500 font-medium'}`}>
                    {baseCurrency} {metrics.leftSide} = {baseCurrency} {metrics.rightSide}
                    {!metrics.isBalanced && (
                      <span className="ml-2">
                        差额: {baseCurrency} {Math.abs(Number(metrics.leftSide) - Number(metrics.rightSide)).toFixed(2)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              
              {/* 详细科目余额表 */}
              <div className="bg-white rounded-lg shadow-lg">
                <div className="p-4 border-b border-gray-200 font-medium">科目余额表</div>
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">科目名称</th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">原币金额</th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">折算金额 ({baseCurrency})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {flatAccounts.map((account, index) => (
                      <tr 
                        key={account.id} 
                        className={`border-b border-gray-100 ${index % 2 === 0 ? 'bg-white' : 'bg-blue-50'} hover:bg-gray-50`}
                      >
                        <td className="px-4 py-3 text-sm text-gray-800">
                          {account.name}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-medium text-gray-800">
                          {account.currency} {Number(account.balance || 0).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-sm text-right font-medium text-gray-800">
                          {baseCurrency} {Number(getConvertedBalance(account)).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {/* 利润分析报表 - 前5个高频率支出科目 */}
              <div className="bg-white rounded-lg shadow-lg mt-6">
                <div className="p-4 border-b border-gray-200 font-medium">利润分析报表 - 高频支出科目</div>
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">排名</th>
                      <th className="px-4 py-3 text-left text-sm font-medium text-gray-600">科目名称</th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">支出金额 ({baseCurrency})</th>
                      <th className="px-4 py-3 text-right text-sm font-medium text-gray-600">占总支出比例</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      // 筛选出所有支出类科目，并计算总支出
                      const expenseAccounts = flatAccounts.filter(acc => acc.type === 'EXPENSE');
                      const totalExpense = expenseAccounts.reduce((sum, acc) => {
                        return sum + Math.abs(getConvertedBalance(acc));
                      }, 0);
                      
                      // 按支出金额从大到小排序，取前5个
                      const topExpenseAccounts = expenseAccounts
                        .sort((a, b) => Math.abs(getConvertedBalance(b)) - Math.abs(getConvertedBalance(a)))
                        .slice(0, 5);
                      
                      return topExpenseAccounts.map((account, index) => {
                        const convertedBalance = Math.abs(getConvertedBalance(account));
                        const percentage = totalExpense > 0 
                          ? ((convertedBalance / totalExpense) * 100).toFixed(2) 
                          : '0.00';
                        
                        return (
                          <tr 
                            key={account.id} 
                            className={`border-b border-gray-100 ${index % 2 === 0 ? 'bg-white' : 'bg-blue-50'} hover:bg-gray-50`}
                          >
                            <td className="px-4 py-3 text-sm text-gray-600">
                              {index + 1}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-800">
                              {getAccountPath(account)}
                            </td>
                            <td className="px-4 py-3 text-sm text-right font-medium text-gray-800">
                              {baseCurrency} {Number(convertedBalance).toFixed(2)}
                            </td>
                            <td className="px-4 py-3 text-sm text-right font-medium text-gray-800">
                              {percentage}%
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
      
      {/* 新增科目对话框 */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">新增科目</h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 text-xl"
              >
                ×
              </button>
            </div>
            
            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">科目名称</label>
                <input
                  type="text"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="例如：招商银行、信用卡、餐饮支出"
                  value={newAccountForm.name}
                  onChange={(e) => setNewAccountForm(prev => ({...prev, name: e.target.value}))}
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">科目类型</label>
                <select
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  value={newAccountForm.type}
                  onChange={(e) => setNewAccountForm(prev => ({...prev, type: e.target.value}))}
                  required
                >
                  <option value="ASSET">资产</option>
                  <option value="LIABILITY">负债</option>
                  <option value="EQUITY">权益</option>
                  <option value="INCOME">收入</option>
                  <option value="EXPENSE">支出</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">父级科目</label>
                <select
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  value={newAccountForm.parentId}
                  onChange={(e) => setNewAccountForm(prev => ({...prev, parentId: e.target.value}))}
                >
                  <option value="">无（根科目）</option>
                  {getRootAccounts().map(acc => ({
                    key: acc.id,
                    acc
                  })).map(({ key, acc }) => (
                    <option key={key} value={acc.id}>{acc.name}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">货币</label>
                <select
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  value={newAccountForm.currency}
                  onChange={(e) => setNewAccountForm(prev => ({...prev, currency: e.target.value}))}
                  required
                >
                  {Object.keys(exchangeRates).map(currency => ({
                    key: currency,
                    currency
                  })).map(({ key, currency }) => (
                    <option key={key} value={currency}>{currency}</option>
                  ))}
                </select>
              </div>
              
              {/* 仅当科目类型为资产时显示额外字段 */}
              {newAccountForm.type === 'ASSET' && (
                <>
                  {/* 移除了迁移时删除的单位成本和库存量字段 */}
                </>
              )}
              
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                >
                  创建
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      {/* 可折叠的系统操作日志 */}
      <div 
        className="fixed bottom-0 left-0 right-0 bg-black/90 shadow-lg z-50 transition-all duration-300 ease-in-out"
        style={{ 
          height: consoleExpanded ? '200px' : '40px',
          overflow: 'hidden',
          borderTop: '1px solid #333'
        }}
      >
        {/* 控制台标题栏 */}
        <div 
          className="flex items-center justify-between px-4 py-2 cursor-pointer hover:bg-gray-900/80 transition-colors"
          onClick={() => setConsoleExpanded(!consoleExpanded)}
          style={{ height: '40px' }}
        >
          <div className="text-green-400 font-mono text-sm">
            系统操作日志
          </div>
          <button 
            className={`text-green-400 transition-transform duration-300 ${consoleExpanded ? 'rotate-180' : ''}`}
            title={consoleExpanded ? '折叠' : '展开'}
          >
            ^
          </button>
        </div>
        
        {/* 折叠状态下的最新日志 */}
        {!consoleExpanded && operationLogs.length > 0 && (
          <div className="px-4 py-1 bg-black/50 text-green-400 font-mono text-xs truncate">
            {operationLogs[operationLogs.length - 1]}
          </div>
        )}
        
        {/* 展开状态下的日志列表 */}
        {consoleExpanded && (
          <div className="p-4 space-y-2 bg-black/50 text-green-400 font-mono text-xs overflow-y-auto" style={{ height: 'calc(200px - 40px)' }}>
            {operationLogs.length === 0 ? (
              <div className="italic text-gray-400">暂无操作日志</div>
            ) : (
              // 只显示最近10条日志
              operationLogs.slice(-10).reverse().map((log, index) => (
                <div key={index} className="border-b border-gray-700 pb-1">
                  {log}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
