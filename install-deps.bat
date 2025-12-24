@echo off

REM 简化版依赖安装脚本
echo 正在安装项目依赖...
npm install

echo 正在安装前端依赖...
cd apps/web
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
cd ..
cd ..

echo 正在安装后端依赖...
cd apps/api
npm install -D prisma
npx prisma generate
cd ..
cd ..

echo 依赖安装完成！
echo 请按照 README.md 配置数据库，然后运行 npm run dev 启动服务器。
pause