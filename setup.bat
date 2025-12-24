@echo off

REM 全栈财务管理系统安装脚本
REM 该脚本将帮助您安装 Node.js、项目依赖和配置数据库

echo 正在检查 Node.js 是否安装...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo Node.js 未安装，正在下载...
    curl -o node-v18.18.2-x64.msi https://nodejs.org/dist/v18.18.2/node-v18.18.2-x64.msi
    echo 正在安装 Node.js...
    msiexec /i node-v18.18.2-x64.msi /quiet /qn /norestart
    echo Node.js 安装完成！
    echo 请重新启动命令提示符，然后再次运行此脚本。
    pause
    exit /b 1
)

echo Node.js 已安装！
echo 正在检查 npm 版本...
npm --version

REM 安装项目依赖
echo 正在安装项目依赖...
npm install

REM 安装前端额外依赖
echo 正在安装前端项目依赖...
cd apps/web
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
cd ..
cd ..

REM 安装后端额外依赖
echo 正在安装后端项目依赖...
cd apps/api
npm install -D prisma
npx prisma generate
cd ..
cd ..

echo 依赖安装完成！
echo 请按照 README.md 文件中的说明配置数据库。
echo 配置完成后，运行以下命令启动开发服务器：
echo npm run dev

pause