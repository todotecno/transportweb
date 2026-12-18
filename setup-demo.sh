#!/bin/bash
# setup-demo.sh - Script para preparar demo
# Ejecutar localmente ANTES de hacer deploy a Vercel

set -e

echo "🚀 Configurando TransportWeb para demo..."
echo ""

echo "=========================================="
echo "PASO 1: Verificar .env.local"
echo "=========================================="

if [ ! -f .env.local ]; then
  echo "❌ .env.local no existe"
  echo "   Copia .env.example a .env.local y completa los valores"
  echo "   cp .env.example .env.local"
  exit 1
fi

echo "✅ .env.local encontrado"

echo ""
echo "=========================================="
echo "PASO 2: Migrar base de datos (si usas local)"
echo "=========================================="
echo "   npx prisma migrate deploy"
echo "   npx prisma db seed"
echo ""
echo "   (Omití estos pasos si usas base en la nube como Neon)"
echo ""

echo "=========================================="
echo "PASO 3: Generar cliente Prisma"
echo "=========================================="
echo "   npx prisma generate"
echo ""

echo "=========================================="
echo "PASO 4: Build local (verificar que funcione)"
echo "=========================================="
echo "   npm run build"
echo ""

echo "=========================================="
echo "PASO 5: Deploy a Vercel"
echo "=========================================="
echo "   vercel --prod"
echo "   O: vercel deploy --prod"
echo ""

echo "=========================================="
echo "✅ ¡Listo para demo!"
echo "=========================================="
echo ""
echo "🔑 Credenciales dev-login (demo):"
echo "   admin@example.com  → ADMIN"
echo "   aprobador@example.com → APROBADOR"
echo "   user1@example.com → USUARIO NORMAL"
echo ""